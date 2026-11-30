import React from 'react';
import { Minus, Square, Copy, X, Pin, PinOff } from 'lucide-react';

interface TitleBarProps {
  title?: string;
  isMaximized: boolean;
  alwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  transparent?: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  title,
  isMaximized,
  alwaysOnTop,
  onToggleAlwaysOnTop,
  transparent = false,
}) => {
  return (
    <header
      className={`h-10 shrink-0 flex items-center justify-between px-3 select-none z-50 transition-colors ${
        transparent
          ? 'bg-gradient-to-b from-black/80 via-black/40 to-transparent'
          : 'bg-[#0F131C] border-b border-white/8'
      }`}
    >
      {/* Left: MX Player Branding */}
      <div className="flex items-center gap-2.5 app-drag flex-1 min-w-0 h-full">
        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#29B6F6] to-[#1565C0] flex items-center justify-center shadow-[0_0_12px_rgba(30,136,229,0.55)] shrink-0">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-white fill-current ml-0.5">
            <polygon points="6,4 20,12 6,20" />
          </svg>
        </div>
        <span className="font-bold tracking-tight text-sm text-white shrink-0">
          MX <span className="text-[#29B6F6] font-semibold">Player</span>
          <span className="ml-1.5 text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1E88E5]/20 text-[#64B5F6] border border-[#1E88E5]/30">
            PC
          </span>
        </span>
        {title && (
          <span className="text-xs text-slate-300/90 truncate ml-2 border-l border-white/10 pl-3">
            {title}
          </span>
        )}
      </div>

      {/* Right: Window Controls */}
      <div className="flex items-center gap-1 app-no-drag">
        <button
          onClick={onToggleAlwaysOnTop}
          title={alwaysOnTop ? 'Disable Always on Top' : 'Pin Always on Top'}
          className={`w-8 h-7 rounded flex items-center justify-center transition-colors ${
            alwaysOnTop
              ? 'bg-[#1E88E5]/25 text-[#29B6F6]'
              : 'text-slate-400 hover:text-white hover:bg-white/10'
          }`}
        >
          {alwaysOnTop ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => void window.mxApi.windowControl('minimize')}
          title="Minimize"
          className="w-9 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => void window.mxApi.windowControl('maximize')}
          title={isMaximized ? 'Restore' : 'Maximize'}
          className="w-9 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          {isMaximized ? <Copy className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => void window.mxApi.windowControl('close')}
          title="Close"
          className="w-9 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-red-500/80 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
