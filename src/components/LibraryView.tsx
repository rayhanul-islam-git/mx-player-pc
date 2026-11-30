import React, { useMemo, useState } from 'react';
import {
  Folder,
  FolderPlus,
  Film,
  Clock,
  Star,
  Search,
  RefreshCw,
  FileVideo,
  Globe,
  LayoutGrid,
  List,
  Play,
  Trash2,
  ArrowLeft,
  FolderOpen,
  X,
} from 'lucide-react';
import type { PersistedState, VideoItem } from '../types';
import { formatFileSize, formatTime } from '../utils/format';

type NavTab = 'folders' | 'all' | 'recent' | 'favorites';
type SortKey = 'newest' | 'name' | 'size';

interface LibraryViewProps {
  videos: VideoItem[];
  state: PersistedState;
  serverPort: number;
  scanning: boolean;
  onRefresh: () => void;
  onAddFolder: () => void;
  onRemoveFolder: (folderPath: string) => void;
  onOpenFiles: () => void;
  onPlayVideo: (video: VideoItem, queue: VideoItem[]) => void;
  onPlayStreamUrl: (url: string, title: string) => void;
  onToggleFavorite: (videoPath: string) => void;
}

interface FolderGroup {
  folderPath: string;
  folderName: string;
  videos: VideoItem[];
  totalSize: number;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  videos,
  state,
  serverPort,
  scanning,
  onRefresh,
  onAddFolder,
  onRemoveFolder,
  onOpenFiles,
  onPlayVideo,
  onPlayStreamUrl,
  onToggleFavorite,
}) => {
  const [activeTab, setActiveTab] = useState<NavTab>('folders');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showStreamModal, setShowStreamModal] = useState(false);
  const [streamUrl, setStreamUrl] = useState('');
  const [streamTitle, setStreamTitle] = useState('');

  const folderGroups = useMemo<FolderGroup[]>(() => {
    const map = new Map<string, FolderGroup>();
    for (const v of videos) {
      const existing = map.get(v.folderPath);
      if (existing) {
        existing.videos.push(v);
        existing.totalSize += v.size;
      } else {
        map.set(v.folderPath, {
          folderPath: v.folderPath,
          folderName: v.folderName,
          videos: [v],
          totalSize: v.size,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.folderName.localeCompare(b.folderName));
  }, [videos]);

  const displayedVideos = useMemo(() => {
    let base: VideoItem[] = [];
    if (activeTab === 'recent') {
      base = state.recentFiles;
    } else if (activeTab === 'favorites') {
      const favSet = new Set(state.favorites);
      base = videos.filter((v) => favSet.has(v.path));
    } else if (activeTab === 'folders' && selectedFolder) {
      base = videos.filter((v) => v.folderPath === selectedFolder);
    } else {
      base = videos;
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (v) => v.name.toLowerCase().includes(q) || v.folderName.toLowerCase().includes(q)
      );
    }

    const sorted = [...base];
    if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'size') {
      sorted.sort((a, b) => b.size - a.size);
    } else if (activeTab !== 'recent') {
      sorted.sort((a, b) => b.modifiedAt - a.modifiedAt);
    }
    return sorted;
  }, [activeTab, selectedFolder, videos, state.recentFiles, state.favorites, searchQuery, sortBy]);

  const showingFoldersGrid = activeTab === 'folders' && !selectedFolder && !searchQuery.trim();

  const handleStreamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = streamUrl.trim();
    if (!trimmed) return;
    onPlayStreamUrl(trimmed, streamTitle.trim() || trimmed);
    setShowStreamModal(false);
    setStreamUrl('');
    setStreamTitle('');
  };

  return (
    <div className="flex-1 flex min-h-0 bg-[#0B0E14]">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 bg-[#0F131C] border-r border-white/8 flex flex-col p-3 gap-4">
        {/* Primary Actions */}
        <div className="space-y-1.5">
          <button
            onClick={onOpenFiles}
            className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#1E88E5] to-[#1976D2] hover:brightness-110 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(30,136,229,0.35)] transition-all"
          >
            <FileVideo className="w-4 h-4" /> Open Video File
          </button>

          <button
            onClick={() => setShowStreamModal(true)}
            className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/8 text-slate-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-[#29B6F6]" /> Network Stream
          </button>
        </div>

        {/* Navigation */}
        <nav className="space-y-1">
          {(
            [
              { id: 'folders', label: 'Folders', icon: Folder, count: folderGroups.length },
              { id: 'all', label: 'All Videos', icon: Film, count: videos.length },
              { id: 'recent', label: 'Recent', icon: Clock, count: state.recentFiles.length },
              { id: 'favorites', label: 'Favorites', icon: Star, count: state.favorites.length },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setSelectedFolder(null);
                }}
                className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-[#1E88E5]/20 text-[#64B5F6] border border-[#1E88E5]/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                <span className="text-[11px] opacity-70">{item.count}</span>
              </button>
            );
          })}
        </nav>

        {/* Watch Folders */}
        <div className="flex-1 min-h-0 flex flex-col border-t border-white/8 pt-3">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
              Library Folders
            </span>
            <button
              onClick={onAddFolder}
              title="Add Folder"
              className="p-1 rounded-md text-[#29B6F6] hover:bg-[#1E88E5]/20 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1">
            {state.folders.map((folder) => {
              const parts = folder.split(/[/\\]/).filter(Boolean);
              const shortName = parts[parts.length - 1] || folder;
              return (
                <div
                  key={folder}
                  className="group flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-300"
                  title={folder}
                >
                  <span className="truncate flex items-center gap-2">
                    <Folder className="w-3.5 h-3.5 text-[#1E88E5] shrink-0" />
                    <span className="truncate">{shortName}</span>
                  </span>
                  <button
                    onClick={() => onRemoveFolder(folder)}
                    title="Remove from library"
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-400 transition-opacity"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="px-6 py-3.5 border-b border-white/8 flex items-center justify-between gap-4 bg-[#0D1119]">
          <div className="flex items-center gap-3 min-w-0">
            {selectedFolder && (
              <button
                onClick={() => setSelectedFolder(null)}
                className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h1 className="text-base font-bold text-white truncate">
              {selectedFolder
                ? selectedFolder.split(/[/\\]/).filter(Boolean).pop()
                : activeTab === 'folders'
                ? 'Local Folders'
                : activeTab === 'all'
                ? 'All Videos'
                : activeTab === 'recent'
                ? 'Recently Played'
                : 'Favorites'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search videos..."
                className="w-56 pl-8 pr-3 py-1.5 rounded-lg bg-white/6 border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#29B6F6]/60"
              />
            </div>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-2.5 py-1.5 rounded-lg bg-[#151B27] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-[#29B6F6]/60"
            >
              <option value="newest">Newest</option>
              <option value="name">Name (A-Z)</option>
              <option value="size">File Size</option>
            </select>

            {/* Grid/List */}
            <div className="flex items-center rounded-lg bg-white/6 p-0.5 border border-white/10">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md ${
                  viewMode === 'grid' ? 'bg-[#1E88E5] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md ${
                  viewMode === 'list' ? 'bg-[#1E88E5] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Refresh */}
            <button
              onClick={onRefresh}
              title="Rescan Library"
              className="p-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin text-[#29B6F6]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {showingFoldersGrid ? (
            folderGroups.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#1E88E5]/15 border border-[#1E88E5]/30 flex items-center justify-center mb-4">
                  <Film className="w-8 h-8 text-[#29B6F6]" />
                </div>
                <h2 className="text-lg font-bold text-white mb-1.5">No Videos Found Yet</h2>
                <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                  Add a folder containing your movies or clips, open any video file directly, or drag &amp; drop a video anywhere onto this window.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={onAddFolder}
                    className="px-4 py-2 rounded-xl bg-[#1E88E5] hover:bg-[#29B6F6] text-white text-xs font-semibold flex items-center gap-2 transition-colors"
                  >
                    <FolderPlus className="w-4 h-4" /> Add Folder
                  </button>
                  <button
                    onClick={onOpenFiles}
                    className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
                  >
                    Open File
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {folderGroups.map((group) => (
                  <button
                    key={group.folderPath}
                    onClick={() => setSelectedFolder(group.folderPath)}
                    className="group text-left p-4 rounded-2xl bg-[#131823] hover:bg-[#192130] border border-white/8 hover:border-[#29B6F6]/45 transition-all flex flex-col gap-3 shadow-md"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#29B6F6]/25 to-[#1565C0]/30 border border-[#29B6F6]/30 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Folder className="w-6 h-6 text-[#29B6F6] fill-[#29B6F6]/25" />
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/8 text-[11px] font-semibold text-slate-300">
                        {group.videos.length} {group.videos.length === 1 ? 'video' : 'videos'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate group-hover:text-[#64B5F6] transition-colors">
                        {group.folderName}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {formatFileSize(group.totalSize)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : displayedVideos.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
              No matching videos found. Drop a video file here to play immediately!
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {displayedVideos.map((video) => {
                const prog = state.progress[video.path];
                const pct =
                  prog && prog.duration > 0 ? Math.min(100, (prog.position / prog.duration) * 100) : 0;
                const isFav = state.favorites.includes(video.path);
                const thumbUrl =
                  serverPort > 0
                    ? `http://127.0.0.1:${serverPort}/thumb?path=${encodeURIComponent(video.path)}`
                    : '';

                return (
                  <div
                    key={video.id}
                    onClick={() => onPlayVideo(video, displayedVideos)}
                    className="group cursor-pointer rounded-2xl bg-[#131823] hover:bg-[#192130] border border-white/8 hover:border-[#29B6F6]/50 overflow-hidden transition-all shadow-md flex flex-col"
                  >
                    {/* Thumbnail */}
                    <div className="relative aspect-video bg-[#0A0D12] overflow-hidden">
                      {thumbUrl && (
                        <img
                          src={thumbUrl}
                          alt={video.name}
                          loading="lazy"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-[#1E88E5]/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all shadow-lg">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>

                      {/* Format pill */}
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-bold text-[#64B5F6] border border-white/10">
                        {video.ext}
                      </span>

                      {/* Favorite toggle */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(video.path);
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white transition-colors"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                          }`}
                        />
                      </button>

                      {/* Duration badge */}
                      {prog?.duration ? (
                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                          {formatTime(prog.duration)}
                        </span>
                      ) : null}

                      {/* MX Blue Resume Bar */}
                      {pct > 1 && (
                        <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
                          <div className="h-full bg-[#29B6F6]" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </div>

                    {/* Meta */}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-1">
                      <h3
                        className="text-xs font-semibold text-white line-clamp-2 leading-snug group-hover:text-[#64B5F6] transition-colors"
                        title={video.name}
                      >
                        {video.name}
                      </h3>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                        <span>{formatFileSize(video.size)}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void window.mxApi.revealInExplorer(video.path);
                          }}
                          title="Show in Explorer"
                          className="p-1 rounded hover:bg-white/10 hover:text-white transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1.5">
              {displayedVideos.map((video) => {
                const prog = state.progress[video.path];
                const isFav = state.favorites.includes(video.path);
                return (
                  <div
                    key={video.id}
                    onClick={() => onPlayVideo(video, displayedVideos)}
                    className="group cursor-pointer px-4 py-2.5 rounded-xl bg-[#131823] hover:bg-[#192130] border border-white/6 hover:border-[#29B6F6]/45 flex items-center justify-between gap-4 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#1E88E5]/20 text-[#29B6F6] flex items-center justify-center shrink-0">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate group-hover:text-[#64B5F6]">
                          {video.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {video.folderName} · {video.ext} · {formatFileSize(video.size)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {prog?.duration ? (
                        <span className="text-[11px] font-mono text-slate-400">
                          {formatTime(prog.position)} / {formatTime(prog.duration)}
                        </span>
                      ) : null}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(video.path);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Network Stream Modal */}
      {showStreamModal && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowStreamModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleStreamSubmit}
            className="w-full max-w-md bg-[#121722] border border-white/12 rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#29B6F6]" /> Open Network Stream
              </h3>
              <button
                type="button"
                onClick={() => setShowStreamModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Stream URL (MP4 / WebM / Direct Video URL)
                </label>
                <input
                  type="url"
                  required
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="https://example.com/video.mp4"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/12 text-xs text-white focus:outline-none focus:border-[#29B6F6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Title (Optional)
                </label>
                <input
                  type="text"
                  value={streamTitle}
                  onChange={(e) => setStreamTitle(e.target.value)}
                  placeholder="My Stream"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/12 text-xs text-white focus:outline-none focus:border-[#29B6F6]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowStreamModal(false)}
                className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-xs text-slate-200 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1E88E5] hover:bg-[#29B6F6] text-xs text-white font-semibold"
              >
                Play Stream
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
