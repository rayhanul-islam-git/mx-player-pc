export interface AudioTrackInfo {
  index: number;
  streamIndex: number;
  codec: string;
  language: string;
  title: string;
  channels: number;
}

export interface SubtitleTrackInfo {
  index: number;
  streamIndex: number;
  codec: string;
  language: string;
  title: string;
  isExternal?: boolean;
  filePath?: string;
}

export interface VideoItem {
  id: string;
  path: string;
  name: string;
  folderPath: string;
  folderName: string;
  ext: string;
  size: number;
  modifiedAt: number;
  duration?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioCodec?: string;
  needsTranscode: boolean;
}

export interface VideoProbeResult {
  duration: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string;
  bitrate: number;
  fps: number;
  audioTracks: AudioTrackInfo[];
  subtitleTracks: SubtitleTrackInfo[];
  externalSubtitles: SubtitleTrackInfo[];
}

export interface PlaybackProgress {
  position: number;
  duration: number;
  lastPlayed: number;
}

export interface SubtitleStyle {
  fontSize: number;
  color: string;
  bgOpacity: number;
  bottomOffset: number;
  bold: boolean;
}

export interface AppSettings {
  decoderMode: 'HW' | 'HW+' | 'SW';
  defaultSpeed: number;
  autoResume: boolean;
  subtitleStyle: SubtitleStyle;
  eqPreset: string;
  eqGains: number[];
}

export interface PersistedState {
  folders: string[];
  favorites: string[];
  progress: Record<string, PlaybackProgress>;
  recentFiles: VideoItem[];
  settings: AppSettings;
}
