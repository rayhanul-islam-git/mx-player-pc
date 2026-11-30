import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { app } from 'electron';
import type { PersistedState, PlaybackProgress, VideoItem } from './types';

const DEFAULT_STATE: PersistedState = {
  folders: [],
  favorites: [],
  progress: {},
  recentFiles: [],
  settings: {
    decoderMode: 'HW',
    defaultSpeed: 1,
    autoResume: true,
    subtitleStyle: {
      fontSize: 24,
      color: '#FFFFFF',
      bgOpacity: 0.65,
      bottomOffset: 56,
      bold: false,
    },
    eqPreset: 'Normal',
    eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
};

export class StateStore {
  private filePath: string;
  private state: PersistedState;

  constructor() {
    const userData = app.getPath('userData');
    this.filePath = path.join(userData, 'mx-player-state.json');
    this.state = this.load();
  }

  private getDefaultFolders(): string[] {
    const candidates = [
      path.join(os.homedir(), 'Videos'),
      path.join(os.homedir(), 'Downloads'),
    ];
    return candidates.filter((dir) => {
      try {
        return fs.existsSync(dir) && fs.statSync(dir).isDirectory();
      } catch {
        return false;
      }
    });
  }

  private load(): PersistedState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        return {
          ...DEFAULT_STATE,
          ...parsed,
          settings: {
            ...DEFAULT_STATE.settings,
            ...(parsed.settings ?? {}),
            subtitleStyle: {
              ...DEFAULT_STATE.settings.subtitleStyle,
              ...(parsed.settings?.subtitleStyle ?? {}),
            },
          },
        };
      }
    } catch (err) {
      console.error('[StateStore] Failed to read state:', err);
    }

    const initial: PersistedState = {
      ...DEFAULT_STATE,
      folders: this.getDefaultFolders(),
    };
    this.state = initial;
    this.persist();
    return initial;
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[StateStore] Failed to write state:', err);
    }
  }

  getState(): PersistedState {
    return this.state;
  }

  updateState(patch: Partial<PersistedState>): PersistedState {
    this.state = {
      ...this.state,
      ...patch,
      settings: patch.settings
        ? {
            ...this.state.settings,
            ...patch.settings,
            subtitleStyle: {
              ...this.state.settings.subtitleStyle,
              ...(patch.settings.subtitleStyle ?? {}),
            },
          }
        : this.state.settings,
    };
    this.persist();
    return this.state;
  }

  addFolder(folderPath: string): PersistedState {
    const normalized = path.normalize(folderPath);
    if (!this.state.folders.includes(normalized)) {
      this.state.folders = [...this.state.folders, normalized];
      this.persist();
    }
    return this.state;
  }

  removeFolder(folderPath: string): PersistedState {
    const normalized = path.normalize(folderPath);
    this.state.folders = this.state.folders.filter((f) => path.normalize(f) !== normalized);
    this.persist();
    return this.state;
  }

  toggleFavorite(videoPath: string): PersistedState {
    const exists = this.state.favorites.includes(videoPath);
    this.state.favorites = exists
      ? this.state.favorites.filter((p) => p !== videoPath)
      : [videoPath, ...this.state.favorites];
    this.persist();
    return this.state;
  }

  saveProgress(video: VideoItem, progress: PlaybackProgress): void {
    this.state.progress[video.path] = progress;
    const filtered = this.state.recentFiles.filter((v) => v.path !== video.path);
    this.state.recentFiles = [video, ...filtered].slice(0, 40);
    this.persist();
  }
}
