import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { PersistedState, PlaybackProgress, VideoItem, VideoProbeResult } from './types';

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

const api: MxApi = {
  getServerPort: () => ipcRenderer.invoke('mx:get-server-port'),
  getState: () => ipcRenderer.invoke('mx:get-state'),
  updateState: (patch) => ipcRenderer.invoke('mx:update-state', patch),
  addFolder: () => ipcRenderer.invoke('mx:add-folder'),
  removeFolder: (folderPath) => ipcRenderer.invoke('mx:remove-folder', folderPath),
  toggleFavorite: (videoPath) => ipcRenderer.invoke('mx:toggle-favorite', videoPath),
  saveProgress: (video, progress) => ipcRenderer.invoke('mx:save-progress', video, progress),
  scanLibrary: () => ipcRenderer.invoke('mx:scan-library'),
  openVideoFiles: () => ipcRenderer.invoke('mx:open-video-files'),
  openSubtitleFile: () => ipcRenderer.invoke('mx:open-subtitle-file'),
  probeVideo: (videoPath) => ipcRenderer.invoke('mx:probe-video', videoPath),
  extractEmbeddedSubtitle: (videoPath, subtitleIndex) =>
    ipcRenderer.invoke('mx:extract-embedded-subtitle', videoPath, subtitleIndex),
  loadExternalSubtitle: (subPath) => ipcRenderer.invoke('mx:load-external-subtitle', subPath),
  buildVideoItem: (filePath) => ipcRenderer.invoke('mx:build-video-item', filePath),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  saveScreenshot: (dataUrl, baseName) => ipcRenderer.invoke('mx:save-screenshot', dataUrl, baseName),
  revealInExplorer: (filePath) => ipcRenderer.invoke('mx:reveal-in-explorer', filePath),
  windowControl: (action, value) => ipcRenderer.invoke('mx:window-control', action, value),
  onWindowStateChange: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: { isMaximized: boolean; isFullScreen: boolean }) =>
      cb(payload);
    ipcRenderer.on('mx:window-state', handler);
    return () => ipcRenderer.removeListener('mx:window-state', handler);
  },
};

contextBridge.exposeInMainWorld('mxApi', api);
