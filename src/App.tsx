import React, { useCallback, useEffect, useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { LibraryView } from './components/LibraryView';
import { PlayerView } from './components/PlayerView';
import type { AppSettings, PersistedState, PlaybackProgress, VideoItem } from './types';

export const App: React.FC = () => {
  const [serverPort, setServerPort] = useState(0);
  const [state, setState] = useState<PersistedState | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [scanning, setScanning] = useState(false);

  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [playlist, setPlaylist] = useState<VideoItem[]>([]);

  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const scanLibrary = useCallback(async () => {
    setScanning(true);
    try {
      const items = await window.mxApi.scanLibrary();
      setVideos(items);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const [port, persisted] = await Promise.all([
        window.mxApi.getServerPort(),
        window.mxApi.getState(),
      ]);
      if (!mounted) return;
      setServerPort(port);
      setState(persisted);
      await scanLibrary();
    };
    void init();

    const unsub = window.mxApi.onWindowStateChange(({ isMaximized: max, isFullScreen: fs }) => {
      setIsMaximized(max);
      setIsFullScreen(fs);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [scanLibrary]);

  const handleAddFolder = async () => {
    const { state: next, addedPath } = await window.mxApi.addFolder();
    setState(next);
    if (addedPath) await scanLibrary();
  };

  const handleRemoveFolder = async (folderPath: string) => {
    const next = await window.mxApi.removeFolder(folderPath);
    setState(next);
    await scanLibrary();
  };

  const handleOpenFiles = async () => {
    const picked = await window.mxApi.openVideoFiles();
    if (picked.length > 0) {
      setPlaylist(picked);
      setActiveVideo(picked[0]);
    }
  };

  const handlePlayVideo = (video: VideoItem, queue: VideoItem[]) => {
    setPlaylist(queue.length > 0 ? queue : [video]);
    setActiveVideo(video);
  };

  const handlePlayStreamUrl = (url: string, title: string) => {
    const streamItem: VideoItem = {
      id: `stream-${Date.now()}`,
      path: url,
      name: title,
      folderPath: 'Network Stream',
      folderName: 'Network Stream',
      ext: 'STREAM',
      size: 0,
      modifiedAt: Date.now(),
      needsTranscode: false,
      isNetworkStream: true,
    };
    setPlaylist([streamItem]);
    setActiveVideo(streamItem);
  };

  const handleToggleFavorite = async (videoPath: string) => {
    const next = await window.mxApi.toggleFavorite(videoPath);
    setState(next);
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    if (!state) return;
    const next = await window.mxApi.updateState({
      settings: { ...state.settings, ...patch },
    });
    setState(next);
  };

  const handleSaveProgress = useCallback(async (video: VideoItem, progress: PlaybackProgress) => {
    if (video.isNetworkStream) return;
    await window.mxApi.saveProgress(video, progress);
    setState((prev) => {
      if (!prev) return prev;
      const filteredRecent = prev.recentFiles.filter((v) => v.path !== video.path);
      return {
        ...prev,
        progress: { ...prev.progress, [video.path]: progress },
        recentFiles: [video, ...filteredRecent].slice(0, 40),
      };
    });
  }, []);

  const handleToggleAlwaysOnTop = async () => {
    const next = await window.mxApi.windowControl('setAlwaysOnTop', !alwaysOnTop);
    setAlwaysOnTop(next);
  };

  // Global drag & drop video files
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    const built: VideoItem[] = [];
    for (const f of files) {
      const filePath = window.mxApi.getPathForFile(f);
      if (filePath) {
        const item = await window.mxApi.buildVideoItem(filePath);
        if (item) built.push(item);
      }
    }
    if (built.length > 0) {
      setPlaylist(built);
      setActiveVideo(built[0]);
    }
  };

  if (!state) {
    return (
      <div className="w-full h-full bg-[#0B0E14] flex items-center justify-center text-slate-400 text-sm">
        Loading MX Player PC...
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex flex-col bg-[#0B0E14] relative overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={(e) => void handleDrop(e)}
    >
      {/* Hide custom titlebar when in native fullscreen video playback */}
      {!isFullScreen && (
        <TitleBar
          title={activeVideo?.name}
          isMaximized={isMaximized}
          alwaysOnTop={alwaysOnTop}
          onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
          transparent={Boolean(activeVideo)}
        />
      )}

      {activeVideo ? (
        <PlayerView
          video={activeVideo}
          playlist={playlist}
          serverPort={serverPort}
          initialProgress={state.progress[activeVideo.path]}
          settings={state.settings}
          isFullScreen={isFullScreen}
          onUpdateSettings={(patch) => void handleUpdateSettings(patch)}
          onSaveProgress={(v, p) => void handleSaveProgress(v, p)}
          onSelectVideo={(v) => setActiveVideo(v)}
          onBack={() => {
            if (isFullScreen) void window.mxApi.windowControl('toggleFullscreen');
            setActiveVideo(null);
          }}
        />
      ) : (
        <LibraryView
          videos={videos}
          state={state}
          serverPort={serverPort}
          scanning={scanning}
          onRefresh={() => void scanLibrary()}
          onAddFolder={() => void handleAddFolder()}
          onRemoveFolder={(f) => void handleRemoveFolder(f)}
          onOpenFiles={() => void handleOpenFiles()}
          onPlayVideo={handlePlayVideo}
          onPlayStreamUrl={handlePlayStreamUrl}
          onToggleFavorite={(p) => void handleToggleFavorite(p)}
        />
      )}

      {/* Drag & Drop Overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 bg-[#1E88E5]/20 backdrop-blur-sm border-2 border-dashed border-[#29B6F6] z-50 flex items-center justify-center">
          <div className="px-6 py-4 rounded-2xl bg-[#0F131C]/95 border border-[#29B6F6]/60 text-white font-semibold text-sm shadow-2xl">
            Drop video files to play in MX Player PC
          </div>
        </div>
      )}
    </div>
  );
};
