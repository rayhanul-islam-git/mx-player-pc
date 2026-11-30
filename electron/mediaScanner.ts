import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AudioTrackInfo, SubtitleTrackInfo, VideoItem, VideoProbeResult } from './types';

const execFileAsync = promisify(execFile);

export const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.avi',
  '.mov',
  '.webm',
  '.flv',
  '.wmv',
  '.m4v',
  '.ts',
  '.m2ts',
  '.mpeg',
  '.mpg',
  '.3gp',
  '.ogv',
]);

export const NATIVE_PLAYABLE_EXTENSIONS = new Set(['.mp4', '.webm', '.m4v', '.ogv']);
export const SUBTITLE_EXTENSIONS = new Set(['.srt', '.vtt', '.ass', '.ssa']);

export function makeVideoId(filePath: string): string {
  return crypto.createHash('sha1').update(filePath.toLowerCase()).digest('hex').slice(0, 16);
}

export function buildVideoItem(filePath: string): VideoItem | null {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    const ext = path.extname(filePath).toLowerCase();
    const folderPath = path.dirname(filePath);
    const folderName = path.basename(folderPath) || folderPath;
    return {
      id: makeVideoId(filePath),
      path: filePath,
      name: path.basename(filePath, ext),
      folderPath,
      folderName,
      ext: ext.replace('.', '').toUpperCase(),
      size: stat.size,
      modifiedAt: stat.mtimeMs,
      needsTranscode: !NATIVE_PLAYABLE_EXTENSIONS.has(ext),
    };
  } catch {
    return null;
  }
}

export function scanFoldersForVideos(folders: string[], maxDepth = 4): VideoItem[] {
  const results: VideoItem[] = [];
  const seen = new Set<string>();

  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '$RECYCLE.BIN') {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (VIDEO_EXTENSIONS.has(ext)) {
          const key = fullPath.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            const item = buildVideoItem(fullPath);
            if (item) results.push(item);
          }
        }
      }
    }
  };

  for (const folder of folders) {
    if (fs.existsSync(folder)) {
      walk(folder, 0);
    }
  }

  results.sort((a, b) => b.modifiedAt - a.modifiedAt);
  return results;
}

export function findExternalSubtitles(videoPath: string): SubtitleTrackInfo[] {
  const dir = path.dirname(videoPath);
  const baseName = path.basename(videoPath, path.extname(videoPath)).toLowerCase();
  const subs: SubtitleTrackInfo[] = [];

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let idx = 0;
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!SUBTITLE_EXTENSIONS.has(ext)) continue;
      const subBase = path.basename(entry.name, ext).toLowerCase();
      if (subBase === baseName || subBase.startsWith(`${baseName}.`) || subBase.startsWith(`${baseName}_`)) {
        const suffix = subBase.slice(baseName.length).replace(/^[._-]+/, '');
        subs.push({
          index: idx++,
          streamIndex: -1,
          codec: ext.replace('.', ''),
          language: suffix || 'External',
          title: entry.name,
          isExternal: true,
          filePath: path.join(dir, entry.name),
        });
      }
    }
  } catch {
    // ignore directory read errors
  }

  return subs;
}

function parseFrameRate(raw?: string): number {
  if (!raw) return 0;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    return den > 0 ? Math.round((num / den) * 100) / 100 : 0;
  }
  return Number(raw) || 0;
}

export async function probeVideoFile(videoPath: string): Promise<VideoProbeResult> {
  const externalSubtitles = findExternalSubtitles(videoPath);

  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        videoPath,
      ],
      { maxBuffer: 10 * 1024 * 1024, timeout: 15000 }
    );

    const parsed = JSON.parse(stdout);
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const format = parsed.format ?? {};

    const videoStream = streams.find((s: Record<string, unknown>) => s.codec_type === 'video');
    const audioStreams = streams.filter((s: Record<string, unknown>) => s.codec_type === 'audio');
    const subStreams = streams.filter((s: Record<string, unknown>) => s.codec_type === 'subtitle');

    const audioTracks: AudioTrackInfo[] = audioStreams.map((s: Record<string, unknown>, i: number) => {
      const tags = (s.tags ?? {}) as Record<string, string>;
      return {
        index: i,
        streamIndex: Number(s.index ?? i),
        codec: String(s.codec_name ?? 'unknown').toUpperCase(),
        language: tags.language || tags.LANGUAGE || `Track ${i + 1}`,
        title: tags.title || tags.TITLE || `Audio ${i + 1} (${String(s.codec_name ?? '').toUpperCase()})`,
        channels: Number(s.channels ?? 2),
      };
    });

    const subtitleTracks: SubtitleTrackInfo[] = subStreams.map((s: Record<string, unknown>, i: number) => {
      const tags = (s.tags ?? {}) as Record<string, string>;
      return {
        index: i,
        streamIndex: Number(s.index ?? i),
        codec: String(s.codec_name ?? 'sub'),
        language: tags.language || tags.LANGUAGE || `Sub ${i + 1}`,
        title: tags.title || tags.TITLE || `Embedded #${i + 1} (${tags.language || 'und'})`,
        isExternal: false,
      };
    });

    return {
      duration: Number(format.duration ?? videoStream?.duration ?? 0) || 0,
      width: Number(videoStream?.width ?? 0) || 0,
      height: Number(videoStream?.height ?? 0) || 0,
      videoCodec: String(videoStream?.codec_name ?? 'unknown').toUpperCase(),
      audioCodec: audioTracks[0]?.codec ?? 'N/A',
      bitrate: Number(format.bit_rate ?? 0) || 0,
      fps: parseFrameRate(String(videoStream?.avg_frame_rate ?? videoStream?.r_frame_rate ?? '')),
      audioTracks,
      subtitleTracks,
      externalSubtitles,
    };
  } catch (err) {
    console.warn('[mediaScanner] ffprobe failed, using fallback:', err);
    return {
      duration: 0,
      width: 0,
      height: 0,
      videoCodec: 'UNKNOWN',
      audioCodec: 'UNKNOWN',
      bitrate: 0,
      fps: 0,
      audioTracks: [],
      subtitleTracks: [],
      externalSubtitles,
    };
  }
}

export async function extractEmbeddedSubtitle(videoPath: string, subtitleIndex: number): Promise<string> {
  const { stdout } = await execFileAsync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      videoPath,
      '-map',
      `0:s:${subtitleIndex}`,
      '-f',
      'webvtt',
      'pipe:1',
    ],
    { maxBuffer: 20 * 1024 * 1024, timeout: 30000 }
  );
  return stdout;
}

export async function readExternalSubtitleAsVtt(subPath: string): Promise<string> {
  const ext = path.extname(subPath).toLowerCase();
  if (ext === '.vtt') {
    return fs.readFileSync(subPath, 'utf-8');
  }
  if (ext === '.srt') {
    const raw = fs.readFileSync(subPath, 'utf-8').replace(/^\uFEFF/, '');
    const vttBody = raw
      .replace(/\r\n/g, '\n')
      .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return `WEBVTT\n\n${vttBody}`;
  }
  // For .ass / .ssa use ffmpeg to convert cleanly to WebVTT
  const { stdout } = await execFileAsync(
    'ffmpeg',
    ['-v', 'error', '-i', subPath, '-f', 'webvtt', 'pipe:1'],
    { maxBuffer: 20 * 1024 * 1024, timeout: 15000 }
  );
  return stdout;
}
