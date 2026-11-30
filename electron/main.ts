import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { MediaServer } from './mediaServer';
import {
  buildVideoItem,
  extractEmbeddedSubtitle,
  probeVideoFile,
  readExternalSubtitleAsVtt,
  scanFoldersForVideos,
} from './mediaScanner';
import { StateStore } from './store';
import type { PersistedState, PlaybackProgress, VideoItem } from './types';

let mainWindow: BrowserWindow | null = null;
let mediaServer: MediaServer | null = null;
let store: StateStore | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 780,
    minWidth: 900,
    minHeight: 560,
    backgroundColor: '#0B0E14',
    frame: false,
    title: 'MX Player PC',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  const emitWindowState = () => {
    if (!mainWindow) return;
    mainWindow.webContents.send('mx:window-state', {
      isMaximized: mainWindow.isMaximized(),
      isFullScreen: mainWindow.isFullScreen(),
    });
  };

  mainWindow.on('maximize', emitWindowState);
  mainWindow.on('unmaximize', emitWindowState);
  mainWindow.on('enter-full-screen', emitWindowState);
  mainWindow.on('leave-full-screen', emitWindowState);

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpc(): void {
  ipcMain.handle('mx:get-server-port', () => mediaServer?.getPort() ?? 0);

  ipcMain.handle('mx:get-state', () => store!.getState());

  ipcMain.handle('mx:update-state', (_e, patch: Partial<PersistedState>) => store!.updateState(patch));

  ipcMain.handle('mx:add-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
      title: 'Add Video Folder to MX Player',
    });
    if (result.canceled || !result.filePaths[0]) {
      return { state: store!.getState(), addedPath: null };
    }
    const addedPath = result.filePaths[0];
    const state = store!.addFolder(addedPath);
    return { state, addedPath };
  });

  ipcMain.handle('mx:remove-folder', (_e, folderPath: string) => store!.removeFolder(folderPath));

  ipcMain.handle('mx:toggle-favorite', (_e, videoPath: string) => store!.toggleFavorite(videoPath));

  ipcMain.handle('mx:save-progress', (_e, video: VideoItem, progress: PlaybackProgress) => {
    store!.saveProgress(video, progress);
  });

  ipcMain.handle('mx:scan-library', () => {
    const folders = store!.getState().folders;
    return scanFoldersForVideos(folders);
  });

  ipcMain.handle('mx:open-video-files', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile', 'multiSelections'],
      title: 'Open Video Files',
      filters: [
        {
          name: 'Video Files',
          extensions: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv', 'm4v', 'ts', 'm2ts', 'mpeg', 'mpg', '3gp'],
        },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled) return [];
    return result.filePaths
      .map((p) => buildVideoItem(p))
      .filter((v): v is VideoItem => v !== null);
  });

  ipcMain.handle('mx:open-subtitle-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile'],
      title: 'Load Subtitle File',
      filters: [
        { name: 'Subtitles', extensions: ['srt', 'vtt', 'ass', 'ssa'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const vtt = await readExternalSubtitleAsVtt(filePath);
    return {
      filePath,
      title: path.basename(filePath),
      vtt,
    };
  });

  ipcMain.handle('mx:probe-video', (_e, videoPath: string) => probeVideoFile(videoPath));

  ipcMain.handle('mx:extract-embedded-subtitle', (_e, videoPath: string, subtitleIndex: number) =>
    extractEmbeddedSubtitle(videoPath, subtitleIndex)
  );

  ipcMain.handle('mx:load-external-subtitle', (_e, subPath: string) =>
    readExternalSubtitleAsVtt(subPath)
  );

  ipcMain.handle('mx:build-video-item', (_e, filePath: string) => buildVideoItem(filePath));

  ipcMain.handle('mx:save-screenshot', async (_e, dataUrl: string, baseName: string) => {
    try {
      const picturesDir = path.join(os.homedir(), 'Pictures', 'MX Player Screenshots');
      fs.mkdirSync(picturesDir, { recursive: true });
      const safeName = baseName.replace(/[<>:"/\\|?*]+/g, '_').slice(0, 60);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const outPath = path.join(picturesDir, `${safeName}_${stamp}.png`);
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(outPath, Buffer.from(base64, 'base64'));
      return outPath;
    } catch (err) {
      console.error('[main] Failed to save screenshot:', err);
      return null;
    }
  });

  ipcMain.handle('mx:reveal-in-explorer', (_e, filePath: string) => {
    shell.showItemInFolder(filePath);
  });

  ipcMain.handle(
    'mx:window-control',
    (_e, action: 'minimize' | 'maximize' | 'close' | 'toggleFullscreen' | 'setAlwaysOnTop', value?: boolean) => {
      if (!mainWindow) return false;
      switch (action) {
        case 'minimize':
          mainWindow.minimize();
          return true;
        case 'maximize':
          if (mainWindow.isMaximized()) mainWindow.unmaximize();
          else mainWindow.maximize();
          return mainWindow.isMaximized();
        case 'close':
          mainWindow.close();
          return true;
        case 'toggleFullscreen': {
          const next = !mainWindow.isFullScreen();
          mainWindow.setFullScreen(next);
          return next;
        }
        case 'setAlwaysOnTop': {
          const onTop = Boolean(value);
          mainWindow.setAlwaysOnTop(onTop, 'floating');
          return onTop;
        }
      }
    }
  );
}

app.whenReady().then(async () => {
  store = new StateStore();
  mediaServer = new MediaServer();
  await mediaServer.start();
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  mediaServer?.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
