import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Sun,
  Lock,
  Unlock,
  Maximize,
  Minimize,
  Subtitles,
  Sliders,
  Gauge,
  Crop,
  Music2,
  Camera,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type {
  AppSettings,
  AspectMode,
  PlaybackProgress,
  SubtitleCue,
  SubtitleStyle,
  SubtitleTrackInfo,
  VideoItem,
  VideoProbeResult,
} from '../types';
import { EQ_PRESETS, MxAudioEngine } from '../utils/audioEngine';
import { formatDeltaTime, formatTime, parseVttSubtitles } from '../utils/format';
import { SubtitleOverlay } from './SubtitleOverlay';
import { ActivePanel, PlayerPanels } from './PlayerPanels';

interface PlayerViewProps {
  video: VideoItem;
  playlist: VideoItem[];
  serverPort: number;
  initialProgress?: PlaybackProgress;
  settings: AppSettings;
  isFullScreen: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveProgress: (video: VideoItem, progress: PlaybackProgress) => void;
  onSelectVideo: (video: VideoItem) => void;
  onBack: () => void;
}

type GestureOsd =
  | { type: 'volume'; value: number }
  | { type: 'brightness'; value: number }
  | { type: 'seek'; targetTime: number; delta: number }
  | { type: 'toast'; text: string };

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
const ASPECT_ORDER: AspectMode[] = ['fit', 'crop', 'stretch', 'original'];
const ASPECT_LABELS: Record<AspectMode, string> = {
  fit: 'Fit to Screen',
  crop: 'Crop',
  stretch: 'Stretch',
  original: '100%',
};

export const PlayerView: React.FC<PlayerViewProps> = ({
  video,
  playlist,
  serverPort,
  initialProgress,
  settings,
  isFullScreen,
  onUpdateSettings,
  onSaveProgress,
  onSelectVideo,
  onBack,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioEngineRef = useRef<MxAudioEngine | null>(null);
  const hideHudTimerRef = useRef<number | null>(null);
  const osdTimerRef = useRef<number | null>(null);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialProgress?.duration || 0);
  const [streamOffset, setStreamOffset] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(settings.defaultSpeed || 1);
  const [decoderMode, setDecoderMode] = useState<'HW' | 'HW+' | 'SW'>(settings.decoderMode || 'HW');

  // Audio & Brightness (MX signature)
  const [volume, setVolume] = useState(100); // 0..200%
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(100); // 25..150%
  const [activeAudioTrack, setActiveAudioTrack] = useState(0);
  const [eqPreset, setEqPreset] = useState(settings.eqPreset || 'Normal');
  const [eqGains, setEqGains] = useState<number[]>(settings.eqGains || EQ_PRESETS.Normal);

  // Visual transform & lock
  const [locked, setLocked] = useState(false);
  const [showUnlockHint, setShowUnlockHint] = useState(false);
  const [aspectMode, setAspectMode] = useState<AspectMode>('fit');
  const [zoomScale, setZoomScale] = useState(100); // 50..300%
  const [rotation, setRotation] = useState(0);
  const [mirrored, setMirrored] = useState(false);

  // HUD & Panels
  const [hudVisible, setHudVisible] = useState(true);
  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [osd, setOsd] = useState<GestureOsd | null>(null);
  const [ripple, setRipple] = useState<{ side: 'left' | 'right'; text: string; key: number } | null>(null);
  const [hoverSeek, setHoverSeek] = useState<{ x: number; time: number } | null>(null);

  // Probed metadata & Subtitles
  const [probeInfo, setProbeInfo] = useState<VideoProbeResult | null>(null);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
  const [activeSubtitleKey, setActiveSubtitleKey] = useState<string | null>(null);
  const [subtitleOffsetMs, setSubtitleOffsetMs] = useState(0);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(settings.subtitleStyle);
  const [extraExternalSubs, setExtraExternalSubs] = useState<SubtitleTrackInfo[]>([]);

  // Tools
  const [loopVideo, setLoopVideo] = useState(false);
  const [abStart, setAbStart] = useState<number | null>(null);
  const [abEnd, setAbEnd] = useState<number | null>(null);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);

  // Gesture tracking ref
  const gestureRef = useRef<{
    active: boolean;
    mode: 'none' | 'brightness' | 'volume' | 'seek';
    startX: number;
    startY: number;
    startVal: number;
    targetSeek: number;
    moved: boolean;
  }>({
    active: false,
    mode: 'none',
    startX: 0,
    startY: 0,
    startVal: 0,
    targetSeek: 0,
    moved: false,
  });

  const isTranscoded = useMemo(() => {
    if (video.isNetworkStream) return false;
    return video.needsTranscode || decoderMode === 'SW' || activeAudioTrack > 0;
  }, [video, decoderMode, activeAudioTrack]);

  const effectiveTime = isTranscoded ? streamOffset + currentTime : currentTime;
  const effectiveDuration = Math.max(duration, probeInfo?.duration ?? 0);

  const videoSrc = useMemo(() => {
    if (video.isNetworkStream) return video.path;
    const params = new URLSearchParams({
      path: video.path,
      mode: decoderMode,
      audioTrack: String(activeAudioTrack),
    });
    if (isTranscoded && streamOffset > 0) {
      params.set('start', String(Math.floor(streamOffset)));
    }
    return `http://127.0.0.1:${serverPort}/stream?${params.toString()}`;
  }, [video, serverPort, decoderMode, activeAudioTrack, isTranscoded, streamOffset]);

  const currentIdx = useMemo(
    () => playlist.findIndex((item) => item.path === video.path),
    [playlist, video.path]
  );

  const allSubtitleTracks = useMemo(() => {
    const emb = probeInfo?.subtitleTracks ?? [];
    const ext = probeInfo?.externalSubtitles ?? [];
    return [...ext, ...extraExternalSubs, ...emb];
  }, [probeInfo, extraExternalSubs]);

  const showOsd = useCallback((next: GestureOsd, ms = 1100) => {
    setOsd(next);
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    osdTimerRef.current = window.setTimeout(() => setOsd(null), ms);
  }, []);

  const revealHud = useCallback(() => {
    if (locked) return;
    setHudVisible(true);
    if (hideHudTimerRef.current) window.clearTimeout(hideHudTimerRef.current);
    hideHudTimerRef.current = window.setTimeout(() => {
      if (activePanel === 'none' && !showSpeedMenu) {
        setHudVisible(false);
      }
    }, 3200);
  }, [locked, activePanel, showSpeedMenu]);

  // Initialize Web Audio Engine
  useEffect(() => {
    const engine = new MxAudioEngine();
    audioEngineRef.current = engine;
    if (videoRef.current) {
      engine.attach(videoRef.current);
      engine.setVolumePercent(volume, muted);
      engine.setEqGains(eqGains);
    }
    return () => {
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioEngineRef.current?.setVolumePercent(volume, muted);
  }, [volume, muted]);

  useEffect(() => {
    audioEngineRef.current?.setEqGains(eqGains);
  }, [eqGains]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  // Probe video metadata & auto-load external subtitle if present
  useEffect(() => {
    let cancelled = false;
    setProbeInfo(null);
    setSubtitleCues([]);
    setActiveSubtitleKey(null);
    setExtraExternalSubs([]);
    setActiveAudioTrack(0);
    setStreamOffset(0);
    setAbStart(null);
    setAbEnd(null);

    if (video.isNetworkStream) return;

    window.mxApi
      .probeVideo(video.path)
      .then(async (info) => {
        if (cancelled) return;
        setProbeInfo(info);
        if (info.duration > 0) setDuration(info.duration);

        // Auto-load first matching external subtitle if available
        if (info.externalSubtitles.length > 0 && info.externalSubtitles[0].filePath) {
          const first = info.externalSubtitles[0];
          try {
            const vtt = await window.mxApi.loadExternalSubtitle(first.filePath!);
            if (!cancelled) {
              setSubtitleCues(parseVttSubtitles(vtt));
              setActiveSubtitleKey(`ext:${first.filePath}`);
              setSubtitlesEnabled(true);
            }
          } catch {
            // ignore auto-load errors
          }
        }
      })
      .catch(() => {
        // ignore probe error
      });

    return () => {
      cancelled = true;
    };
  }, [video.path, video.isNetworkStream]);

  // Auto-resume saved position on video change
  const resumedForRef = useRef<string | null>(null);
  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    if (Number.isFinite(el.duration) && el.duration > 0 && !isTranscoded) {
      setDuration(el.duration);
    }
    el.playbackRate = playbackSpeed;
    audioEngineRef.current?.attach(el);
    audioEngineRef.current?.setVolumePercent(volume, muted);

    if (
      settings.autoResume &&
      initialProgress &&
      initialProgress.position > 5 &&
      initialProgress.duration > 0 &&
      initialProgress.position < initialProgress.duration - 10 &&
      resumedForRef.current !== video.path
    ) {
      resumedForRef.current = video.path;
      if (isTranscoded) {
        setStreamOffset(Math.floor(initialProgress.position));
      } else {
        el.currentTime = initialProgress.position;
      }
      showOsd({ type: 'toast', text: `Resumed at ${formatTime(initialProgress.position)}` }, 1600);
    }

    el.play().catch(() => {
      setIsPlaying(false);
    });
  };

  // Periodic progress saving
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (effectiveDuration > 0 && effectiveTime > 1) {
        onSaveProgress(video, {
          position: effectiveTime,
          duration: effectiveDuration,
          lastPlayed: Date.now(),
        });
      }
    }, 4000);
    return () => {
      window.clearInterval(interval);
      if (effectiveDuration > 0 && effectiveTime > 1) {
        onSaveProgress(video, {
          position: effectiveTime,
          duration: effectiveDuration,
          lastPlayed: Date.now(),
        });
      }
    };
  }, [video, effectiveTime, effectiveDuration, onSaveProgress]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepMinutes === null) return;
    const id = window.setInterval(() => {
      setSleepMinutes((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          videoRef.current?.pause();
          setIsPlaying(false);
          showOsd({ type: 'toast', text: 'Sleep timer ended — playback paused' }, 2500);
          return null;
        }
        return prev - 1;
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, [sleepMinutes, showOsd]);

  const seekTo = useCallback(
    (targetSeconds: number) => {
      const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, targetSeconds) : targetSeconds);
      if (isTranscoded) {
        setStreamOffset(clamped);
        setCurrentTime(0);
      } else if (videoRef.current) {
        videoRef.current.currentTime = clamped;
        setCurrentTime(clamped);
      }
    },
    [effectiveDuration, isTranscoded]
  );

  const seekBy = useCallback(
    (delta: number, showSideRipple = false) => {
      const next = Math.max(0, Math.min(effectiveDuration || 999999, effectiveTime + delta));
      seekTo(next);
      showOsd({ type: 'seek', targetTime: next, delta });
      if (showSideRipple) {
        setRipple({
          side: delta < 0 ? 'left' : 'right',
          text: `${delta > 0 ? '+' : ''}${delta}s`,
          key: Date.now(),
        });
        window.setTimeout(() => setRipple(null), 500);
      }
    },
    [effectiveDuration, effectiveTime, seekTo, showOsd]
  );

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    audioEngineRef.current?.resume();
    if (el.paused) {
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
    revealHud();
  }, [revealHud]);

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const t = el.currentTime;
    setCurrentTime(t);
    const totalNow = isTranscoded ? streamOffset + t : t;
    if (abStart !== null && abEnd !== null && abEnd > abStart && totalNow >= abEnd) {
      seekTo(abStart);
    }
  };

  const handlePrevNext = useCallback(
    (dir: -1 | 1) => {
      if (playlist.length <= 1 || currentIdx === -1) return;
      const nextIdx = (currentIdx + dir + playlist.length) % playlist.length;
      onSelectVideo(playlist[nextIdx]);
    },
    [playlist, currentIdx, onSelectVideo]
  );

  const cycleAspect = useCallback(() => {
    const nextIdx = (ASPECT_ORDER.indexOf(aspectMode) + 1) % ASPECT_ORDER.length;
    const next = ASPECT_ORDER[nextIdx];
    setAspectMode(next);
    setZoomScale(100);
    showOsd({ type: 'toast', text: `Display: ${ASPECT_LABELS[next]}` });
  }, [aspectMode, showOsd]);

  const cycleDecoder = useCallback(() => {
    const order: Array<'HW' | 'HW+' | 'SW'> = ['HW', 'HW+', 'SW'];
    const next = order[(order.indexOf(decoderMode) + 1) % order.length];
    const currentPos = effectiveTime;
    setDecoderMode(next);
    onUpdateSettings({ decoderMode: next });
    if (next === 'SW' || video.needsTranscode) {
      setStreamOffset(Math.floor(currentPos));
    }
    showOsd({
      type: 'toast',
      text: `Decoder: ${next} ${next === 'SW' ? '(FFmpeg Software)' : '(Hardware Accelerated)'}`,
    });
  }, [decoderMode, effectiveTime, onUpdateSettings, showOsd, video.needsTranscode]);

  const handleScreenshot = useCallback(async () => {
    const el = videoRef.current;
    if (!el || el.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    const saved = await window.mxApi.saveScreenshot(dataUrl, video.name);
    if (saved) {
      showOsd({ type: 'toast', text: 'Screenshot saved to Pictures/MX Player Screenshots' }, 2000);
    }
  }, [video.name, showOsd]);

  const handlePiP = useCallback(async () => {
    const el = videoRef.current;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      showOsd({ type: 'toast', text: 'Picture-in-Picture unavailable' });
    }
  }, [showOsd]);

  const handleSelectSubtitle = useCallback(
    async (track: SubtitleTrackInfo | null) => {
      if (!track) {
        setActiveSubtitleKey(null);
        setSubtitleCues([]);
        showOsd({ type: 'toast', text: 'Subtitles Off' });
        return;
      }
      try {
        let vtt = '';
        if (track.isExternal && track.filePath) {
          vtt = await window.mxApi.loadExternalSubtitle(track.filePath);
          setActiveSubtitleKey(`ext:${track.filePath}`);
        } else {
          showOsd({ type: 'toast', text: 'Extracting embedded subtitle...' }, 2000);
          vtt = await window.mxApi.extractEmbeddedSubtitle(video.path, track.index);
          setActiveSubtitleKey(`emb:${track.index}`);
        }
        setSubtitleCues(parseVttSubtitles(vtt));
        setSubtitlesEnabled(true);
        showOsd({ type: 'toast', text: `Subtitle: ${track.title}` });
      } catch {
        showOsd({ type: 'toast', text: 'Failed to load subtitle track' });
      }
    },
    [video.path, showOsd]
  );

  const handleLoadExternalSubtitle = useCallback(async () => {
    const picked = await window.mxApi.openSubtitleFile();
    if (!picked) return;
    const newTrack: SubtitleTrackInfo = {
      index: extraExternalSubs.length,
      streamIndex: -1,
      codec: 'vtt',
      language: 'External',
      title: picked.title,
      isExternal: true,
      filePath: picked.filePath,
    };
    setExtraExternalSubs((prev) => [...prev, newTrack]);
    setSubtitleCues(parseVttSubtitles(picked.vtt));
    setActiveSubtitleKey(`ext:${picked.filePath}`);
    setSubtitlesEnabled(true);
    showOsd({ type: 'toast', text: `Loaded: ${picked.title}` });
  }, [extraExternalSubs.length, showOsd]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (locked && e.key.toLowerCase() !== 'k') return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          e.preventDefault();
          seekBy(5);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seekBy(-5);
          break;
        case 'l':
        case 'L':
          seekBy(10, true);
          break;
        case 'j':
        case 'J':
          seekBy(-10, true);
          break;
        case 'ArrowUp':
          e.preventDefault();
          setMuted(false);
          setVolume((v) => {
            const next = Math.min(200, v + 5);
            showOsd({ type: 'volume', value: next });
            return next;
          });
          break;
        case 'ArrowDown':
          e.preventDefault();
          setVolume((v) => {
            const next = Math.max(0, v - 5);
            showOsd({ type: 'volume', value: next });
            return next;
          });
          break;
        case 'b':
          setBrightness((b) => {
            const next = Math.min(150, b + 5);
            showOsd({ type: 'brightness', value: next });
            return next;
          });
          break;
        case 'B':
          setBrightness((b) => {
            const next = Math.max(25, b - 5);
            showOsd({ type: 'brightness', value: next });
            return next;
          });
          break;
        case 'f':
        case 'F':
          void window.mxApi.windowControl('toggleFullscreen');
          break;
        case 'm':
        case 'M':
          setMuted((m) => {
            showOsd({ type: 'toast', text: !m ? 'Muted' : `Volume ${volume}%` });
            return !m;
          });
          break;
        case 'k':
        case 'K':
          setLocked((prev) => {
            const next = !prev;
            if (!next) setHudVisible(true);
            return next;
          });
          break;
        case 'z':
        case 'Z':
          cycleAspect();
          break;
        case '[':
          setPlaybackSpeed((s) => {
            const next = Math.max(0.25, Math.round((s - 0.25) * 100) / 100);
            showOsd({ type: 'toast', text: `Speed: ${next}x` });
            return next;
          });
          break;
        case ']':
          setPlaybackSpeed((s) => {
            const next = Math.min(4, Math.round((s + 0.25) * 100) / 100);
            showOsd({ type: 'toast', text: `Speed: ${next}x` });
            return next;
          });
          break;
        case 's':
        case 'S':
          void handleScreenshot();
          break;
        case 'c':
        case 'C':
          setSubtitlesEnabled((prev) => {
            showOsd({ type: 'toast', text: !prev ? 'Subtitles On' : 'Subtitles Off' });
            return !prev;
          });
          break;
        case 'Escape':
          if (activePanel !== 'none') {
            setActivePanel('none');
          } else if (isFullScreen) {
            void window.mxApi.windowControl('toggleFullscreen');
          } else {
            onBack();
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    locked,
    togglePlay,
    seekBy,
    showOsd,
    volume,
    cycleAspect,
    handleScreenshot,
    activePanel,
    isFullScreen,
    onBack,
  ]);

  // Signature MX Player Mouse Drag Gestures (Left = Brightness, Right = Volume 0..200%, Horizontal = Seek)
  const handleSurfaceMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (locked) {
      setShowUnlockHint(true);
      window.setTimeout(() => setShowUnlockHint(false), 2600);
      return;
    }
    if (activePanel !== 'none') {
      setActivePanel('none');
      return;
    }
    if (showSpeedMenu) {
      setShowSpeedMenu(false);
    }

    gestureRef.current = {
      active: true,
      mode: 'none',
      startX: e.clientX,
      startY: e.clientY,
      startVal: 0,
      targetSeek: effectiveTime,
      moved: false,
    };
  };

  const handleSurfaceMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    revealHud();
    const g = gestureRef.current;
    if (!g.active || locked) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (g.mode === 'none') {
      if (Math.hypot(dx, dy) < 14) return;
      g.moved = true;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        g.mode = 'seek';
        g.startVal = effectiveTime;
      } else {
        const relX = (g.startX - rect.left) / rect.width;
        if (relX < 0.48) {
          g.mode = 'brightness';
          g.startVal = brightness;
        } else {
          g.mode = 'volume';
          g.startVal = volume;
        }
      }
    }

    if (g.mode === 'brightness') {
      const deltaPct = (-dy / (rect.height * 0.55)) * 100;
      const next = Math.round(Math.max(25, Math.min(150, g.startVal + deltaPct)));
      setBrightness(next);
      showOsd({ type: 'brightness', value: next });
    } else if (g.mode === 'volume') {
      const deltaPct = (-dy / (rect.height * 0.55)) * 150;
      const next = Math.round(Math.max(0, Math.min(200, g.startVal + deltaPct)));
      setMuted(false);
      setVolume(next);
      showOsd({ type: 'volume', value: next });
    } else if (g.mode === 'seek') {
      const secondsPerWidth = Math.min(180, Math.max(60, effectiveDuration * 0.25));
      const deltaSec = (dx / rect.width) * secondsPerWidth;
      const target = Math.max(0, Math.min(effectiveDuration || 999999, g.startVal + deltaSec));
      g.targetSeek = target;
      showOsd({ type: 'seek', targetTime: target, delta: target - g.startVal });
    }
  };

  const handleSurfaceMouseUp = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    if (g.mode === 'seek' && g.moved) {
      seekTo(g.targetSeek);
    } else if (!g.moved && !locked) {
      togglePlay();
    }
    gestureRef.current.active = false;
    gestureRef.current.mode = 'none';
  };

  const handleSurfaceDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (locked) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.3) {
      seekBy(-10, true);
    } else if (relX > 0.7) {
      seekBy(10, true);
    } else {
      void window.mxApi.windowControl('toggleFullscreen');
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (locked || activePanel !== 'none') return;
    if (e.ctrlKey) {
      const delta = e.deltaY < 0 ? 10 : -10;
      setZoomScale((z) => {
        const next = Math.max(50, Math.min(300, z + delta));
        showOsd({ type: 'toast', text: `Zoom: ${next}%` });
        return next;
      });
      return;
    }
    if (e.shiftKey) {
      seekBy(e.deltaY < 0 ? 5 : -5);
      return;
    }
    const delta = e.deltaY < 0 ? 5 : -5;
    setMuted(false);
    setVolume((v) => {
      const next = Math.max(0, Math.min(200, v + delta));
      showOsd({ type: 'volume', value: next });
      return next;
    });
  };

  // Video transform CSS
  const videoClass =
    aspectMode === 'crop'
      ? 'w-full h-full object-cover'
      : aspectMode === 'stretch'
      ? 'w-full h-full object-fill'
      : aspectMode === 'original'
      ? 'max-w-none max-h-none'
      : 'w-full h-full object-contain';

  const videoTransform = `scale(${(zoomScale / 100) * (mirrored ? -1 : 1)}, ${
    zoomScale / 100
  }) rotate(${rotation}deg)`;

  const progressPct = effectiveDuration > 0 ? Math.min(100, (effectiveTime / effectiveDuration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 w-full h-full bg-black overflow-hidden select-none ${
        !hudVisible && !locked ? 'cursor-none' : 'cursor-default'
      }`}
      onMouseMove={handleSurfaceMouseMove}
      onMouseDown={handleSurfaceMouseDown}
      onMouseUp={handleSurfaceMouseUp}
      onMouseLeave={() => {
        gestureRef.current.active = false;
      }}
      onDoubleClick={handleSurfaceDoubleClick}
      onWheel={handleWheel}
    >
      {/* Video Element */}
      <div
        className="w-full h-full flex items-center justify-center transition-[filter] duration-75"
        style={{ filter: `brightness(${brightness}%)` }}
      >
        <video
          ref={videoRef}
          src={videoSrc}
          crossOrigin="anonymous"
          loop={loopVideo}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsBuffering(false);
            setIsPlaying(true);
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            if (!loopVideo && playlist.length > 1 && currentIdx < playlist.length - 1) {
              handlePrevNext(1);
            }
          }}
          className={`${videoClass} transition-transform duration-150`}
          style={{ transform: videoTransform }}
        />
      </div>

      {/* Buffering Spinner */}
      {isBuffering && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
          <div className="p-4 rounded-full bg-black/60 backdrop-blur-md border border-white/10">
            <Loader2 className="w-8 h-8 text-[#29B6F6] animate-spin" />
          </div>
        </div>
      )}

      {/* Custom Subtitles */}
      <SubtitleOverlay
        cues={subtitleCues}
        currentTime={effectiveTime}
        offsetMs={subtitleOffsetMs}
        enabled={subtitlesEnabled}
        style={subtitleStyle}
      />

      {/* Double-tap Seek Ripple */}
      {ripple && (
        <div
          key={ripple.key}
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-30 flex flex-col items-center justify-center w-28 h-28 rounded-full bg-[#1E88E5]/30 border border-[#29B6F6]/60 text-white font-bold text-lg animate-mx-ripple ${
            ripple.side === 'left' ? 'left-16' : 'right-16'
          }`}
        >
          {ripple.text}
        </div>
      )}

      {/* Signature MX Player Gesture OSD */}
      {osd && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
          {osd.type === 'brightness' && (
            <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-2xl bg-black/75 backdrop-blur-md border border-white/12 shadow-2xl">
              <Sun className="w-8 h-8 text-[#29B6F6]" />
              <div className="w-36 h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#1E88E5] to-[#29B6F6] rounded-full transition-all duration-75"
                  style={{ width: `${((osd.value - 25) / 125) * 100}%` }}
                />
              </div>
              <span className="text-sm font-bold text-white tracking-wide">
                Brightness {osd.value}%
              </span>
            </div>
          )}

          {osd.type === 'volume' && (
            <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-2xl bg-black/75 backdrop-blur-md border border-white/12 shadow-2xl">
              {osd.value === 0 ? (
                <VolumeX className="w-8 h-8 text-red-400" />
              ) : (
                <Volume2 className={`w-8 h-8 ${osd.value > 100 ? 'text-amber-400' : 'text-[#29B6F6]'}`} />
              )}
              <div className="w-40 h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    osd.value > 100
                      ? 'bg-gradient-to-r from-[#29B6F6] via-amber-400 to-orange-500'
                      : 'bg-gradient-to-r from-[#1E88E5] to-[#29B6F6]'
                  }`}
                  style={{ width: `${(osd.value / 200) * 100}%` }}
                />
              </div>
              <span className="text-sm font-bold text-white tracking-wide">
                Volume {osd.value}%{' '}
                {osd.value > 100 && <span className="text-amber-400 text-xs ml-1">SW BOOST</span>}
              </span>
            </div>
          )}

          {osd.type === 'seek' && (
            <div className="px-6 py-4 rounded-2xl bg-black/75 backdrop-blur-md border border-white/12 text-center shadow-2xl">
              <div className="text-2xl font-bold text-white tracking-tight">
                {formatTime(osd.targetTime)}
              </div>
              <div className="text-sm font-semibold text-[#29B6F6] mt-0.5">
                [{formatDeltaTime(osd.delta)}]
              </div>
            </div>
          )}

          {osd.type === 'toast' && (
            <div className="px-5 py-2.5 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-sm font-medium text-white shadow-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#29B6F6]" />
              {osd.text}
            </div>
          )}
        </div>
      )}

      {/* Screen Lock Unlock Button */}
      {locked && (
        <div
          className={`absolute top-6 left-6 z-40 transition-opacity duration-200 ${
            showUnlockHint ? 'opacity-100' : 'opacity-45 hover:opacity-100'
          }`}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              setLocked(false);
              setHudVisible(true);
              showOsd({ type: 'toast', text: 'Screen Unlocked' });
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1E88E5] hover:bg-[#29B6F6] text-white font-semibold text-xs shadow-[0_0_20px_rgba(30,136,229,0.65)] transition-all"
          >
            <Unlock className="w-4 h-4" /> Unlock Screen
          </button>
        </div>
      )}

      {/* TOP HUD */}
      {!locked && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className={`absolute top-0 inset-x-0 px-5 pt-4 pb-10 bg-gradient-to-b from-black/85 via-black/45 to-transparent z-30 flex items-center justify-between gap-4 transition-opacity duration-200 ${
            hudVisible || activePanel !== 'none' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onBack}
              title="Back to Library (Esc)"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">{video.name}</h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-300/80">
                <span>{video.ext}</span>
                {probeInfo?.height ? <span>· {probeInfo.width}×{probeInfo.height}</span> : null}
                {probeInfo?.videoCodec ? <span>· {probeInfo.videoCodec}</span> : null}
              </div>
            </div>
          </div>

          {/* Right MX Top Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* HW / HW+ / SW Decoder pill */}
            <button
              onClick={cycleDecoder}
              title="Switch Decoder (HW / HW+ / SW)"
              className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wide border transition-colors ${
                decoderMode === 'SW'
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-[#1E88E5]/25 border-[#29B6F6]/50 text-[#64B5F6] hover:bg-[#1E88E5]/35'
              }`}
            >
              {decoderMode}
            </button>

            {/* Playback Speed */}
            <div className="relative">
              <button
                onClick={() => setShowSpeedMenu((s) => !s)}
                title="Playback Speed ([ / ])"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <Gauge className="w-3.5 h-3.5 text-[#29B6F6]" />
                {playbackSpeed}x
              </button>
              {showSpeedMenu && (
                <div className="absolute right-0 mt-2 w-32 bg-[#101520]/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-2xl p-1.5 grid grid-cols-2 gap-1 z-50">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      onClick={() => {
                        setPlaybackSpeed(sp);
                        setShowSpeedMenu(false);
                        showOsd({ type: 'toast', text: `Speed: ${sp}x` });
                      }}
                      className={`py-1.5 rounded-lg text-xs font-medium ${
                        playbackSpeed === sp
                          ? 'bg-[#1E88E5] text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Audio & EQ */}
            <button
              onClick={() => setActivePanel((p) => (p === 'audio' ? 'none' : 'audio'))}
              title="Audio Tracks & 10-Band EQ"
              className={`p-2 rounded-lg transition-colors ${
                activePanel === 'audio'
                  ? 'bg-[#1E88E5] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Music2 className="w-4 h-4" />
            </button>

            {/* Subtitles */}
            <button
              onClick={() => setActivePanel((p) => (p === 'subtitle' ? 'none' : 'subtitle'))}
              title="Subtitles (C)"
              className={`p-2 rounded-lg transition-colors ${
                activePanel === 'subtitle'
                  ? 'bg-[#1E88E5] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Subtitles className="w-4 h-4" />
            </button>

            {/* Screenshot quick button */}
            <button
              onClick={() => void handleScreenshot()}
              title="Capture Screenshot (S)"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>

            {/* More Tools */}
            <button
              onClick={() => setActivePanel((p) => (p === 'tools' ? 'none' : 'tools'))}
              title="Tools & Media Info"
              className={`p-2 rounded-lg transition-colors ${
                activePanel === 'tools'
                  ? 'bg-[#1E88E5] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SIDE FLOATING PANELS */}
      <PlayerPanels
        activePanel={activePanel}
        onClose={() => setActivePanel('none')}
        volume={volume}
        onVolumeChange={(v) => {
          setMuted(false);
          setVolume(v);
        }}
        audioTracks={probeInfo?.audioTracks ?? []}
        activeAudioTrack={activeAudioTrack}
        onSelectAudioTrack={(idx) => {
          const pos = effectiveTime;
          setActiveAudioTrack(idx);
          setStreamOffset(Math.floor(pos));
          showOsd({ type: 'toast', text: `Audio Track #${idx + 1}` });
        }}
        eqPreset={eqPreset}
        eqGains={eqGains}
        onSelectEqPreset={(preset) => {
          const nextGains = EQ_PRESETS[preset] ?? EQ_PRESETS.Normal;
          setEqPreset(preset);
          setEqGains(nextGains);
          onUpdateSettings({ eqPreset: preset, eqGains: nextGains });
        }}
        onChangeEqBand={(bandIdx, gain) => {
          const next = [...eqGains];
          next[bandIdx] = gain;
          setEqPreset('Custom');
          setEqGains(next);
          onUpdateSettings({ eqPreset: 'Custom', eqGains: next });
        }}
        subtitlesEnabled={subtitlesEnabled}
        onToggleSubtitles={() => setSubtitlesEnabled((s) => !s)}
        subtitleTracks={allSubtitleTracks}
        activeSubtitleKey={activeSubtitleKey}
        onSelectSubtitle={(track) => void handleSelectSubtitle(track)}
        onLoadExternalSubtitle={() => void handleLoadExternalSubtitle()}
        subtitleOffsetMs={subtitleOffsetMs}
        onChangeSubtitleOffset={setSubtitleOffsetMs}
        subtitleStyle={subtitleStyle}
        onChangeSubtitleStyle={(patch) => {
          const next = { ...subtitleStyle, ...patch };
          setSubtitleStyle(next);
          onUpdateSettings({ subtitleStyle: next });
        }}
        loopVideo={loopVideo}
        onToggleLoop={() => setLoopVideo((l) => !l)}
        abStart={abStart}
        abEnd={abEnd}
        onSetA={() => {
          setAbStart(effectiveTime);
          showOsd({ type: 'toast', text: `Point A set: ${formatTime(effectiveTime)}` });
        }}
        onSetB={() => {
          setAbEnd(effectiveTime);
          showOsd({ type: 'toast', text: `Point B set: ${formatTime(effectiveTime)}` });
        }}
        onClearAB={() => {
          setAbStart(null);
          setAbEnd(null);
          showOsd({ type: 'toast', text: 'A-B Repeat cleared' });
        }}
        rotation={rotation}
        onRotate={() => setRotation((r) => (r + 90) % 360)}
        mirrored={mirrored}
        onToggleMirror={() => setMirrored((m) => !m)}
        sleepMinutes={sleepMinutes}
        onSetSleepTimer={(m) => {
          setSleepMinutes(m);
          showOsd({ type: 'toast', text: m ? `Sleep timer: ${m} min` : 'Sleep timer off' });
        }}
        onScreenshot={() => void handleScreenshot()}
        onPiP={() => void handlePiP()}
        probeInfo={probeInfo}
        videoPath={video.path}
        videoSize={video.size}
      />

      {/* BOTTOM HUD */}
      {!locked && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className={`absolute bottom-0 inset-x-0 px-5 pt-12 pb-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent z-30 space-y-3 transition-opacity duration-200 ${
            hudVisible || activePanel !== 'none' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Seekbar */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-slate-200 w-14 text-right shrink-0">
              {formatTime(effectiveTime)}
            </span>

            <div
              className="relative flex-1 h-6 flex items-center cursor-pointer group"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                setHoverSeek({ x: e.clientX - rect.left, time: ratio * effectiveDuration });
              }}
              onMouseLeave={() => setHoverSeek(null)}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekTo(ratio * effectiveDuration);
              }}
            >
              {/* Hover timestamp tooltip */}
              {hoverSeek && effectiveDuration > 0 && (
                <div
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded bg-black/90 border border-white/15 text-[11px] font-mono text-white"
                  style={{ left: `${hoverSeek.x}px` }}
                >
                  {formatTime(hoverSeek.time)}
                </div>
              )}

              <div className="w-full h-1.5 group-hover:h-2 transition-all rounded-full bg-white/20 relative overflow-hidden">
                {/* A-B Range highlight */}
                {abStart !== null && abEnd !== null && effectiveDuration > 0 && (
                  <div
                    className="absolute inset-y-0 bg-amber-400/50"
                    style={{
                      left: `${(abStart / effectiveDuration) * 100}%`,
                      width: `${Math.max(0, ((abEnd - abStart) / effectiveDuration) * 100)}%`,
                    }}
                  />
                )}
                <div
                  className="h-full bg-gradient-to-r from-[#1E88E5] to-[#29B6F6] rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Scrubber thumb */}
              <div
                className="w-3.5 h-3.5 rounded-full bg-[#29B6F6] shadow-[0_0_10px_rgba(41,182,246,0.9)] absolute -translate-x-1/2 scale-90 group-hover:scale-125 transition-transform"
                style={{ left: `${progressPct}%` }}
              />
            </div>

            <span className="text-xs font-mono text-slate-300 w-14 shrink-0">
              {formatTime(effectiveDuration)}
            </span>
          </div>

          {/* Control Bar */}
          <div className="flex items-center justify-between gap-4">
            {/* Left: Lock + Volume */}
            <div className="flex items-center gap-2.5 w-60">
              <button
                onClick={() => {
                  setLocked(true);
                  setHudVisible(false);
                  setActivePanel('none');
                }}
                title="Lock Screen (K)"
                className="p-2 rounded-full hover:bg-white/15 text-slate-200 hover:text-white transition-colors"
              >
                <Lock className="w-4 h-4" />
              </button>

              <button
                onClick={() => setMuted((m) => !m)}
                title="Mute (M)"
                className="p-2 rounded-full hover:bg-white/15 text-slate-200 hover:text-white transition-colors"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className={`w-4 h-4 ${volume > 100 ? 'text-amber-400' : 'text-[#29B6F6]'}`} />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={200}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(Number(e.target.value));
                }}
                className="w-24 mx-slider"
              />
              <span
                className={`text-[11px] font-semibold w-10 ${
                  volume > 100 ? 'text-amber-400' : 'text-slate-300'
                }`}
              >
                {muted ? '0%' : `${volume}%`}
              </span>
            </div>

            {/* Center: Transport */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => handlePrevNext(-1)}
                disabled={playlist.length <= 1}
                title="Previous Video"
                className="p-2 rounded-full hover:bg-white/15 text-white disabled:opacity-30 transition-colors"
              >
                <SkipBack className="w-5 h-5" />
              </button>

              <button
                onClick={() => seekBy(-10, true)}
                title="Rewind 10s (J)"
                className="p-2 rounded-full hover:bg-white/15 text-white transition-colors"
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              <button
                onClick={togglePlay}
                title="Play / Pause (Space)"
                className="w-12 h-12 rounded-full bg-gradient-to-br from-[#29B6F6] to-[#1565C0] hover:brightness-110 text-white flex items-center justify-center shadow-[0_0_24px_rgba(30,136,229,0.6)] transition-all active:scale-95"
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>

              <button
                onClick={() => seekBy(10, true)}
                title="Forward 10s (L)"
                className="p-2 rounded-full hover:bg-white/15 text-white transition-colors"
              >
                <RotateCw className="w-5 h-5" />
              </button>

              <button
                onClick={() => handlePrevNext(1)}
                disabled={playlist.length <= 1}
                title="Next Video"
                className="p-2 rounded-full hover:bg-white/15 text-white disabled:opacity-30 transition-colors"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>

            {/* Right: Aspect/Zoom + Fullscreen */}
            <div className="flex items-center justify-end gap-2 w-60">
              <button
                onClick={cycleAspect}
                title="Cycle Aspect Ratio / Zoom (Z)"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                <Crop className="w-3.5 h-3.5 text-[#29B6F6]" />
                <span>{zoomScale !== 100 ? `${zoomScale}%` : ASPECT_LABELS[aspectMode]}</span>
              </button>

              <button
                onClick={() => void window.mxApi.windowControl('toggleFullscreen')}
                title="Fullscreen (F)"
                className="p-2 rounded-full hover:bg-white/15 text-white transition-colors"
              >
                {isFullScreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
