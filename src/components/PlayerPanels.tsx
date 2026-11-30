import React from 'react';
import {
  X,
  Volume2,
  Subtitles,
  Upload,
  RotateCw,
  FlipHorizontal,
  Camera,
  Clock,
  Repeat,
  PictureInPicture2,
  Info,
  Sliders,
} from 'lucide-react';
import type { AudioTrackInfo, SubtitleStyle, SubtitleTrackInfo, VideoProbeResult } from '../types';
import { EQ_LABELS, EQ_PRESETS } from '../utils/audioEngine';
import { formatFileSize, formatTime } from '../utils/format';

export type ActivePanel = 'none' | 'audio' | 'subtitle' | 'tools';

interface PlayerPanelsProps {
  activePanel: ActivePanel;
  onClose: () => void;
  // Audio & EQ
  volume: number;
  onVolumeChange: (val: number) => void;
  audioTracks: AudioTrackInfo[];
  activeAudioTrack: number;
  onSelectAudioTrack: (idx: number) => void;
  eqPreset: string;
  eqGains: number[];
  onSelectEqPreset: (preset: string) => void;
  onChangeEqBand: (bandIdx: number, gain: number) => void;
  // Subtitles
  subtitlesEnabled: boolean;
  onToggleSubtitles: () => void;
  subtitleTracks: SubtitleTrackInfo[];
  activeSubtitleKey: string | null;
  onSelectSubtitle: (track: SubtitleTrackInfo | null) => void;
  onLoadExternalSubtitle: () => void;
  subtitleOffsetMs: number;
  onChangeSubtitleOffset: (ms: number) => void;
  subtitleStyle: SubtitleStyle;
  onChangeSubtitleStyle: (patch: Partial<SubtitleStyle>) => void;
  // Tools
  loopVideo: boolean;
  onToggleLoop: () => void;
  abStart: number | null;
  abEnd: number | null;
  onSetA: () => void;
  onSetB: () => void;
  onClearAB: () => void;
  rotation: number;
  onRotate: () => void;
  mirrored: boolean;
  onToggleMirror: () => void;
  sleepMinutes: number | null;
  onSetSleepTimer: (mins: number | null) => void;
  onScreenshot: () => void;
  onPiP: () => void;
  probeInfo: VideoProbeResult | null;
  videoPath: string;
  videoSize: number;
}

const SUB_COLORS = ['#FFFFFF', '#FFEB3B', '#4FC3F7', '#69F0AE', '#FF8A65'];

export const PlayerPanels: React.FC<PlayerPanelsProps> = ({
  activePanel,
  onClose,
  volume,
  onVolumeChange,
  audioTracks,
  activeAudioTrack,
  onSelectAudioTrack,
  eqPreset,
  eqGains,
  onSelectEqPreset,
  onChangeEqBand,
  subtitlesEnabled,
  onToggleSubtitles,
  subtitleTracks,
  activeSubtitleKey,
  onSelectSubtitle,
  onLoadExternalSubtitle,
  subtitleOffsetMs,
  onChangeSubtitleOffset,
  subtitleStyle,
  onChangeSubtitleStyle,
  loopVideo,
  onToggleLoop,
  abStart,
  abEnd,
  onSetA,
  onSetB,
  onClearAB,
  rotation,
  onRotate,
  mirrored,
  onToggleMirror,
  sleepMinutes,
  onSetSleepTimer,
  onScreenshot,
  onPiP,
  probeInfo,
  videoPath,
  videoSize,
}) => {
  if (activePanel === 'none') return null;

  return (
    <div
      className="absolute right-4 top-16 bottom-24 w-96 max-w-[92vw] bg-[#101520]/95 backdrop-blur-xl border border-white/12 rounded-2xl shadow-2xl z-40 flex flex-col overflow-hidden"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          {activePanel === 'audio' && (
            <>
              <Volume2 className="w-4 h-4 text-[#29B6F6]" /> Audio & 10-Band Equalizer
            </>
          )}
          {activePanel === 'subtitle' && (
            <>
              <Subtitles className="w-4 h-4 text-[#29B6F6]" /> Subtitles
            </>
          )}
          {activePanel === 'tools' && (
            <>
              <Sliders className="w-4 h-4 text-[#29B6F6]" /> Player Tools & Info
            </>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {activePanel === 'audio' && (
          <>
            {/* 200% Software Volume Boost */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/8">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-slate-200">Software Volume Boost</span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-full text-[11px] ${
                    volume > 100
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-[#1E88E5]/20 text-[#29B6F6]'
                  }`}
                >
                  {Math.round(volume)}% {volume > 100 ? 'BOOST' : ''}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={1}
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="w-full mx-slider"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>0%</span>
                <span>100%</span>
                <span className="text-amber-400">200% (SW)</span>
              </div>
            </div>

            {/* Audio Tracks */}
            <div>
              <h4 className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
                Audio Tracks
              </h4>
              {audioTracks.length === 0 ? (
                <p className="text-slate-400 bg-white/5 rounded-lg p-2.5">Default Audio Track</p>
              ) : (
                <div className="space-y-1.5">
                  {audioTracks.map((track) => {
                    const active = track.index === activeAudioTrack;
                    return (
                      <button
                        key={track.index}
                        onClick={() => onSelectAudioTrack(track.index)}
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors flex items-center justify-between ${
                          active
                            ? 'bg-[#1E88E5]/20 border-[#29B6F6]/60 text-white'
                            : 'bg-white/5 border-white/8 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate font-medium">{track.title}</span>
                        <span className="text-[10px] text-slate-400 ml-2 shrink-0">
                          {track.language.toUpperCase()} · {track.channels}ch
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 10-Band EQ */}
            <div>
              <h4 className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
                10-Band Equalizer
              </h4>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {Object.keys(EQ_PRESETS).map((preset) => (
                  <button
                    key={preset}
                    onClick={() => onSelectEqPreset(preset)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                      eqPreset === preset
                        ? 'bg-[#1E88E5] text-white'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-10 gap-1 bg-white/5 rounded-xl p-3 border border-white/8">
                {EQ_LABELS.map((label, idx) => {
                  const val = eqGains[idx] ?? 0;
                  return (
                    <div key={label} className="flex flex-col items-center gap-1.5">
                      <span className="text-[9px] text-slate-400">
                        {val > 0 ? `+${val}` : val}
                      </span>
                      <div className="h-24 flex items-center justify-center">
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={val}
                          onChange={(e) => onChangeEqBand(idx, Number(e.target.value))}
                          className="w-20 -rotate-90 mx-slider"
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 font-medium">{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activePanel === 'subtitle' && (
          <>
            <div className="flex items-center justify-between bg-white/5 rounded-xl p-3 border border-white/8">
              <span className="font-medium text-slate-200">Show Subtitles</span>
              <button
                onClick={onToggleSubtitles}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                  subtitlesEnabled ? 'bg-[#1E88E5]' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    subtitlesEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              onClick={onLoadExternalSubtitle}
              className="w-full py-2.5 px-3 rounded-xl bg-[#1E88E5]/20 hover:bg-[#1E88E5]/30 border border-[#29B6F6]/40 text-[#64B5F6] font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4" /> Open External Subtitle (.srt / .vtt / .ass)
            </button>

            {/* Track list */}
            <div>
              <h4 className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
                Available Tracks
              </h4>
              <div className="space-y-1.5">
                <button
                  onClick={() => onSelectSubtitle(null)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                    activeSubtitleKey === null
                      ? 'bg-[#1E88E5]/20 border-[#29B6F6]/60 text-white'
                      : 'bg-white/5 border-white/8 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Off (None)
                </button>
                {subtitleTracks.map((track) => {
                  const key = track.isExternal ? `ext:${track.filePath}` : `emb:${track.index}`;
                  const active = activeSubtitleKey === key;
                  return (
                    <button
                      key={key}
                      onClick={() => onSelectSubtitle(track)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors flex items-center justify-between ${
                        active
                          ? 'bg-[#1E88E5]/20 border-[#29B6F6]/60 text-white'
                          : 'bg-white/5 border-white/8 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{track.title}</span>
                      <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/10 text-slate-300 ml-2 shrink-0">
                        {track.isExternal ? 'EXT' : track.codec}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sync Offset */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/8 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">Subtitle Sync</span>
                <span className="text-[#29B6F6] font-semibold">
                  {subtitleOffsetMs > 0 ? `+${subtitleOffsetMs}` : subtitleOffsetMs} ms
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[-500, -100, 0, 100, 500].map((delta) => (
                  <button
                    key={delta}
                    onClick={() => onChangeSubtitleOffset(delta === 0 ? 0 : subtitleOffsetMs + delta)}
                    className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-medium"
                  >
                    {delta === 0 ? 'Reset' : delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>
            </div>

            {/* Styling */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/8 space-y-3">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Font Size</span>
                  <span className="text-slate-400">{subtitleStyle.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={44}
                  value={subtitleStyle.fontSize}
                  onChange={(e) => onChangeSubtitleStyle({ fontSize: Number(e.target.value) })}
                  className="w-full mx-slider"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Background Opacity</span>
                  <span className="text-slate-400">{Math.round(subtitleStyle.bgOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={subtitleStyle.bgOpacity}
                  onChange={(e) => onChangeSubtitleStyle({ bgOpacity: Number(e.target.value) })}
                  className="w-full mx-slider"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Vertical Position</span>
                  <span className="text-slate-400">{subtitleStyle.bottomOffset}px</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={200}
                  step={4}
                  value={subtitleStyle.bottomOffset}
                  onChange={(e) => onChangeSubtitleStyle({ bottomOffset: Number(e.target.value) })}
                  className="w-full mx-slider"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-300">Text Color</span>
                <div className="flex items-center gap-1.5">
                  {SUB_COLORS.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => onChangeSubtitleStyle({ color: hex })}
                      className={`w-5 h-5 rounded-full border-2 transition-transform ${
                        subtitleStyle.color === hex ? 'border-[#29B6F6] scale-115' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {activePanel === 'tools' && (
          <>
            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onScreenshot}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/8 flex items-center gap-2.5 text-slate-200 transition-colors"
              >
                <Camera className="w-4 h-4 text-[#29B6F6]" /> Screenshot
              </button>
              <button
                onClick={onPiP}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/8 flex items-center gap-2.5 text-slate-200 transition-colors"
              >
                <PictureInPicture2 className="w-4 h-4 text-[#29B6F6]" /> Picture-in-PiP
              </button>
              <button
                onClick={onRotate}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/8 flex items-center gap-2.5 text-slate-200 transition-colors"
              >
                <RotateCw className="w-4 h-4 text-[#29B6F6]" /> Rotate ({rotation}°)
              </button>
              <button
                onClick={onToggleMirror}
                className={`p-3 rounded-xl border flex items-center gap-2.5 transition-colors ${
                  mirrored
                    ? 'bg-[#1E88E5]/20 border-[#29B6F6]/60 text-white'
                    : 'bg-white/5 hover:bg-white/10 border-white/8 text-slate-200'
                }`}
              >
                <FlipHorizontal className="w-4 h-4 text-[#29B6F6]" /> Mirror
              </button>
            </div>

            {/* Loop & A-B Repeat */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/8 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200 flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5 text-[#29B6F6]" /> Loop Video
                </span>
                <button
                  onClick={onToggleLoop}
                  className={`px-2.5 py-1 rounded-lg font-medium ${
                    loopVideo ? 'bg-[#1E88E5] text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {loopVideo ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-slate-300 font-medium">A-B Repeat</span>
                  <span className="text-[11px] text-[#29B6F6]">
                    {abStart !== null ? formatTime(abStart) : '--:--'} →{' '}
                    {abEnd !== null ? formatTime(abEnd) : '--:--'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={onSetA}
                    className="py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium"
                  >
                    Set A
                  </button>
                  <button
                    onClick={onSetB}
                    className="py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium"
                  >
                    Set B
                  </button>
                  <button
                    onClick={onClearAB}
                    className="py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 font-medium"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            {/* Sleep Timer */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/8 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#29B6F6]" /> Sleep Timer
                </span>
                <span className="text-[#29B6F6] font-medium">
                  {sleepMinutes ? `${sleepMinutes} min left` : 'Off'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[null, 15, 30, 60].map((m) => (
                  <button
                    key={String(m)}
                    onClick={() => onSetSleepTimer(m)}
                    className={`py-1.5 rounded-lg font-medium ${
                      sleepMinutes === m
                        ? 'bg-[#1E88E5] text-white'
                        : 'bg-white/10 hover:bg-white/15 text-slate-300'
                    }`}
                  >
                    {m === null ? 'Off' : `${m}m`}
                  </button>
                ))}
              </div>
            </div>

            {/* Media Info */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/8 space-y-1.5">
              <h4 className="font-medium text-slate-200 flex items-center gap-1.5 mb-2">
                <Info className="w-3.5 h-3.5 text-[#29B6F6]" /> Media Properties
              </h4>
              <div className="grid grid-cols-2 gap-y-1 text-[11px]">
                <span className="text-slate-400">Resolution</span>
                <span className="text-slate-200 text-right">
                  {probeInfo?.width ? `${probeInfo.width} × ${probeInfo.height}` : 'Unknown'}
                </span>
                <span className="text-slate-400">Video Codec</span>
                <span className="text-slate-200 text-right">{probeInfo?.videoCodec ?? 'N/A'}</span>
                <span className="text-slate-400">Audio Codec</span>
                <span className="text-slate-200 text-right">{probeInfo?.audioCodec ?? 'N/A'}</span>
                <span className="text-slate-400">Frame Rate</span>
                <span className="text-slate-200 text-right">
                  {probeInfo?.fps ? `${probeInfo.fps} fps` : 'N/A'}
                </span>
                <span className="text-slate-400">File Size</span>
                <span className="text-slate-200 text-right">{formatFileSize(videoSize)}</span>
              </div>
              <p className="text-[10px] text-slate-400 break-all pt-2 border-t border-white/8">
                {videoPath}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
