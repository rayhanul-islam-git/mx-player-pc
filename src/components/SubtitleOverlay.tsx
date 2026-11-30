import React from 'react';
import type { SubtitleCue, SubtitleStyle } from '../types';

interface SubtitleOverlayProps {
  cues: SubtitleCue[];
  currentTime: number;
  offsetMs: number;
  enabled: boolean;
  style: SubtitleStyle;
}

export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = ({
  cues,
  currentTime,
  offsetMs,
  enabled,
  style,
}) => {
  if (!enabled || cues.length === 0) return null;

  const adjusted = currentTime - offsetMs / 1000;
  const activeCues = cues.filter((c) => adjusted >= c.start && adjusted <= c.end);
  if (activeCues.length === 0) return null;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-8 z-20 transition-all"
      style={{ bottom: `${style.bottomOffset}px` }}
    >
      {activeCues.map((cue, idx) => (
        <div
          key={`${cue.start}-${idx}`}
          className="max-w-4xl text-center whitespace-pre-line rounded-lg px-3.5 py-1.5 leading-snug mb-1"
          style={{
            fontSize: `${style.fontSize}px`,
            color: style.color,
            fontWeight: style.bold ? 700 : 500,
            backgroundColor: `rgba(0, 0, 0, ${style.bgOpacity})`,
            textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)',
          }}
        >
          {cue.text}
        </div>
      ))}
    </div>
  );
};
