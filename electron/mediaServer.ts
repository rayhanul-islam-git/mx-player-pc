import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app } from 'electron';
import { makeVideoId, NATIVE_PLAYABLE_EXTENSIONS } from './mediaScanner';

const execFileAsync = promisify(execFile);

const MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mov': 'video/quicktime',
};

export class MediaServer {
  private server: http.Server | null = null;
  private port = 0;
  private thumbDir: string;
  private inFlightThumbs = new Map<string, Promise<string | null>>();

  constructor() {
    this.thumbDir = path.join(app.getPath('userData'), 'thumbs');
    fs.mkdirSync(this.thumbDir, { recursive: true });
  }

  async start(): Promise<number> {
    if (this.server && this.port > 0) return this.port;

    this.server = http.createServer((req, res) => {
      this.handleRequest(req, res).catch((err) => {
        console.error('[MediaServer] Request error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Internal media server error');
        }
      });
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', () => resolve());
    });

    const addr = this.server.address();
    this.port = typeof addr === 'object' && addr ? addr.port : 0;
    return this.port;
  }

  getPort(): number {
    return this.port;
  }

  stop(): void {
    this.server?.close();
    this.server = null;
    this.port = 0;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://127.0.0.1:${this.port}`);
    const filePath = url.searchParams.get('path');

    if (!filePath || !fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('File not found');
      return;
    }

    if (url.pathname === '/thumb') {
      await this.serveThumbnail(filePath, res);
      return;
    }

    if (url.pathname === '/stream') {
      const mode = (url.searchParams.get('mode') ?? 'HW').toUpperCase();
      const start = Math.max(0, Number(url.searchParams.get('start') ?? 0) || 0);
      const audioTrack = Math.max(0, Number(url.searchParams.get('audioTrack') ?? 0) || 0);
      const ext = path.extname(filePath).toLowerCase();

      const useDirect =
        NATIVE_PLAYABLE_EXTENSIONS.has(ext) && mode !== 'SW' && audioTrack === 0 && start === 0;

      if (useDirect) {
        this.serveDirectFile(filePath, req, res);
      } else {
        this.serveTranscodedStream(filePath, start, audioTrack, mode, req, res);
      }
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  }

  private serveDirectFile(
    filePath: string,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): void {
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_MAP[ext] ?? 'video/mp4';
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      const start = match?.[1] ? parseInt(match[1], 10) : 0;
      const end = match?.[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;

      if (start >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });

      const stream = fs.createReadStream(filePath, { start, end });
      stream.pipe(res);
      req.on('close', () => stream.destroy());
      return;
    }

    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
    req.on('close', () => stream.destroy());
  }

  private serveTranscodedStream(
    filePath: string,
    startSeconds: number,
    audioTrack: number,
    mode: string,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): void {
    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Cache-Control': 'no-store',
    });

    const args: string[] = ['-v', 'error'];
    if (startSeconds > 0) {
      args.push('-ss', String(startSeconds));
    }
    args.push('-i', filePath);
    args.push('-map', '0:v:0');
    args.push('-map', `0:a:${audioTrack}?`);

    // SW mode forces software H.264 encode for maximum compatibility; HW/HW+ tries fast H.264 encode
    if (mode === 'SW') {
      args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-crf', '22', '-pix_fmt', 'yuv420p');
    } else {
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p');
    }

    args.push(
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '192k',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1'
    );

    const ff = spawn('ffmpeg', args, { windowsHide: true });
    ff.stdout.pipe(res);

    ff.on('error', (err) => {
      console.error('[MediaServer] ffmpeg spawn error:', err);
      if (!res.writableEnded) res.end();
    });

    req.on('close', () => {
      if (!ff.killed) {
        ff.kill('SIGKILL');
      }
    });
  }

  private async serveThumbnail(filePath: string, res: http.ServerResponse): Promise<void> {
    const id = makeVideoId(filePath);
    const thumbPath = path.join(this.thumbDir, `${id}.jpg`);

    if (!fs.existsSync(thumbPath)) {
      let pending = this.inFlightThumbs.get(id);
      if (!pending) {
        pending = this.generateThumbnail(filePath, thumbPath).finally(() => {
          this.inFlightThumbs.delete(id);
        });
        this.inFlightThumbs.set(id, pending);
      }
      await pending;
    }

    if (fs.existsSync(thumbPath)) {
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=86400',
      });
      fs.createReadStream(thumbPath).pipe(res);
    } else {
      res.writeHead(404);
      res.end();
    }
  }

  private async generateThumbnail(videoPath: string, outPath: string): Promise<string | null> {
    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-ss',
          '00:00:04',
          '-i',
          videoPath,
          '-frames:v',
          '1',
          '-vf',
          'scale=480:-1:force_original_aspect_ratio=decrease',
          '-q:v',
          '4',
          '-y',
          outPath,
        ],
        { timeout: 12000, windowsHide: true }
      );
      if (fs.existsSync(outPath)) return outPath;
    } catch {
      // fallback at 0s for very short clips
      try {
        await execFileAsync(
          'ffmpeg',
          [
            '-v',
            'error',
            '-i',
            videoPath,
            '-frames:v',
            '1',
            '-vf',
            'scale=480:-1:force_original_aspect_ratio=decrease',
            '-q:v',
            '4',
            '-y',
            outPath,
          ],
          { timeout: 12000, windowsHide: true }
        );
        if (fs.existsSync(outPath)) return outPath;
      } catch {
        return null;
      }
    }
    return null;
  }
}
