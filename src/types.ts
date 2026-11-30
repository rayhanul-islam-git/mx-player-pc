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
  isNetworkStream?: boolean;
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

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export type AspectMode = 'fit' | 'crop' | 'stretch' | 'original';

export interface MxApi {
  getServerPort: () => Promise<number>;
  getState: () => Promise<PersistedState>;
  updateState: (patch: Partial<PersistedState>) => Promise<PersistedState>;
  addFolder: () => Promise<{ state: PersistedState; addedPath: string | null }>;
  removeFolder: (folderPath: string) => Promise<PersistedState>;
  toggleFavorite: (videoPath: string) => Promise<PersistedState>;
  saveProgress: (video: VideoItem, progress: PlaybackProgress) => Promise<void>;
  scanLibrary: () => Promise<VideoItem[]>;
  openVideoFiles: () => Promise<VideoItem[]>;
  openSubtitleFile: () => Promise<{ filePath: string; title: string; vtt: string } | null>;
  probeVideo: (videoPath: string) => Promise<VideoProbeResult>;
  extractEmbeddedSubtitle: (videoPath: string, subtitleIndex: number) => Promise<string>;
  loadExternalSubtitle: (subPath: string) => Promise<string>;
  buildVideoItem: (filePath: string) => Promise<VideoItem | null>;
  getPathForFile: (file: File) => string;
  saveScreenshot: (dataUrl: string, baseName: string) => Promise<string | null>;
  revealInExplorer: (filePath: string) => Promise<void>;
  windowControl: (
    action: 'minimize' | 'maximize' | 'close' | 'toggleFullscreen' | 'setAlwaysOnTop',
    value?: boolean
  ) => Promise<boolean>;
  onWindowStateChange: (cb: (state: { isMaximized: boolean; isFullScreen: boolean }) => void) => () => void;
}

declare global {
  interface Window {
    mxApi: MxApi;
  }
}
