import { Pause, Volume2, VolumeX } from 'lucide-react';
import type { LeadStats } from '../game/types';

interface CenterHudProps {
  remainingSec: number;
  lead: LeadStats;
  sessionScore: { top: number; bottom: number; draws: number };
  muted: boolean;
  isPlaying: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

/**
 * Compact 16-bit arcade scoreboard bar seated right above the pixel tug-of-war stage.
 * Keeps the sky, referee starting gun, and speech bubbles 100% unobstructed.
 */
export function CenterHud({
  remainingSec,
  lead,
  sessionScore,
  muted,
  isPlaying,
  onToggleMute,
  onPause,
}: CenterHudProps) {
  const formattedTime =
    remainingSec < 10 ? remainingSec.toFixed(1) : Math.ceil(remainingSec).toString();
  const isUrgent = isPlaying && remainingSec <= 10 && remainingSec > 0;
  const redWidthPct = lead.topTerritoryPct;

  return (
    <section
      aria-label="對戰計分與優勢條"
      data-testid="center-hud"
      className="relative z-20 w-full bg-[#241d31] border-b-[3px] border-[#16121e] px-2 sm:px-4 py-1.5 select-none"
    >
      <div className="max-w-[780px] mx-auto flex items-center gap-2 sm:gap-3">
        {/* Session Score Badge (Red : Blue) */}
        <div
          className="flex items-center gap-1 px-2 py-1 bg-[#16121e] border-2 border-[#54476b] font-mono-num text-xs sm:text-sm shrink-0 whitespace-nowrap"
          title="本輪累計勝場"
        >
          <span className="text-[#ff6b72] font-bold">紅 {sessionScore.top}</span>
          <span className="text-slate-400">:</span>
          <span className="text-[#6cb2ff] font-bold">藍 {sessionScore.bottom}</span>
        </div>

        {/* Pixel Tug-of-War Advantage Meter */}
        <div className="flex-1 min-w-0">
          <div className="relative h-6 sm:h-7 w-full bg-[#16121e] border-2 border-[#16121e] overflow-hidden shadow-[inset_0_2px_0_rgba(0,0,0,0.6)]">
            {/* Red Left Territory */}
            <div
              className="absolute inset-y-0 left-0 bg-[#e8383d] transition-[width] duration-75 ease-out"
              style={{ width: `${redWidthPct}%` }}
            />
            {/* Blue Right Territory */}
            <div
              className="absolute inset-y-0 right-0 bg-[#2f6fe0] transition-[width] duration-75 ease-out"
              style={{ width: `${100 - redWidthPct}%` }}
            />
            {/* Top pixel highlight bar */}
            <div
              className="absolute top-0 inset-x-0 h-[3px] bg-white/25 pointer-events-none"
              aria-hidden="true"
            />
            {/* Center 50% marker */}
            <div
              className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-[#16121e] z-10"
              aria-hidden="true"
            />
            {/* Advantage Pointer Flag */}
            <div
              data-testid="advantage-pointer"
              className="absolute top-0 bottom-0 -translate-x-1/2 flex items-center justify-center z-20 transition-[left] duration-75 ease-out"
              style={{ left: `${redWidthPct}%` }}
            >
              <div className="w-3 h-full bg-[#ffe14d] border-x-2 border-[#16121e]" />
            </div>

            {/* Territory Percentage Labels */}
            <div className="absolute inset-0 z-30 flex items-center justify-between px-2 text-[11px] sm:text-xs font-mono-num font-bold text-white drop-shadow-[1px_1px_0_#16121e]">
              <span>{lead.topTerritoryPct}%</span>
              <span>{lead.bottomTerritoryPct}%</span>
            </div>
          </div>
        </div>

        {/* Pixel Timer Badge */}
        <div
          className={`px-2 sm:px-2.5 py-1 border-2 border-[#16121e] font-mono-num text-xs sm:text-base font-bold shrink-0 whitespace-nowrap ${
            isUrgent
              ? 'bg-[#e8383d] text-[#ffe14d]'
              : 'bg-[#16121e] text-[#ffe14d]'
          }`}
        >
          <span data-testid="match-timer">{formattedTime}s</span>
        </div>

        {/* Mute & Pause Pixel Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? '開啟音效' : '靜音'}
            className="pixel-btn w-8 h-8 sm:w-9 sm:h-9 bg-[#3a304d] hover:bg-[#4c3f63] text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {isPlaying && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="暫停對戰"
              className="pixel-btn w-8 h-8 sm:w-9 sm:h-9 bg-[#ffd23f] hover:bg-[#ffe14d] text-[#16121e] flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
