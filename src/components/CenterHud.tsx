import { Maximize2, Minimize2, Pause, Volume2, VolumeX } from 'lucide-react';
import type { LeadStats } from '../game/types';

interface CenterHudProps {
  topCpm: number;
  bottomCpm: number;
  remainingSec: number;
  lead: LeadStats;
  sessionScore: { top: number; bottom: number; draws: number };
  muted: boolean;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  isPlaying: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onPause: () => void;
}

export function CenterHud({
  topCpm,
  bottomCpm,
  remainingSec,
  lead,
  sessionScore,
  muted,
  fullscreenSupported,
  isFullscreen,
  isPlaying,
  onToggleMute,
  onToggleFullscreen,
  onPause,
}: CenterHudProps) {
  const formattedTime =
    remainingSec < 10 ? remainingSec.toFixed(1) : Math.ceil(remainingSec).toString();
  const isUrgent = isPlaying && remainingSec <= 10 && remainingSec > 0;

  // Pointer position across horizontal advantage gauge: 0% (full Blue/bottom) .. 50% (even) .. 100% (full Red/top)
  // Let's keep Left = Red (Top P1), Right = Blue (Bottom P2) so the meter is intuitive and mirrored symmetrically
  const redWidthPct = lead.topTerritoryPct;

  const topLeadText =
    lead.leader === 'top'
      ? `領先 +${lead.leadMarginPct}%`
      : lead.leader === 'bottom'
        ? `落後 -${lead.leadMarginPct}%`
        : '勢均力敵 0%';

  const bottomLeadText =
    lead.leader === 'bottom'
      ? `領先 +${lead.leadMarginPct}%`
      : lead.leader === 'top'
        ? `落後 -${lead.leadMarginPct}%`
        : '勢均力敵 0%';

  const centerAdvantageLabel =
    lead.leader === 'top'
      ? `▼ 紅方下推優勢 +${lead.leadMarginPct}%`
      : lead.leader === 'bottom'
        ? `▲ 藍方上推優勢 +${lead.leadMarginPct}%`
        : '勢均力敵 50 / 50';

  return (
    <section
      aria-label="對戰即時數據與優勢指標"
      data-testid="center-hud"
      className="relative z-20 w-full bg-[#13161D] border-y border-white/15 px-3 sm:px-6 py-2 shadow-[0_0_32px_rgba(0,0,0,0.65)] pointer-events-none select-none"
    >
      <div className="max-w-[820px] mx-auto flex flex-col gap-1.5">
        {/* TOP PLAYER READOUT (Rotated 180deg so top player reads upright) */}
        <div className="rotate-180 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-rose-300/90 whitespace-nowrap">
              紅方頻率
            </span>
            <span
              data-testid="top-cpm"
              className="font-mono-num text-lg sm:text-2xl font-bold text-white leading-none"
            >
              {topCpm}
            </span>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">
              次/分
            </span>
          </div>

          <div
            data-testid="top-lead"
            className={`font-mono-num text-xs sm:text-sm font-bold whitespace-nowrap ${
              lead.leader === 'top'
                ? 'text-rose-400'
                : lead.leader === 'bottom'
                  ? 'text-slate-400'
                  : 'text-slate-200'
            }`}
          >
            {topLeadText}
          </div>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[11px] text-slate-400">剩餘</span>
            <span
              className={`font-mono-num text-base sm:text-xl font-bold leading-none ${
                isUrgent ? 'text-amber-400' : 'text-white'
              }`}
            >
              {formattedTime}s
            </span>
          </div>
        </div>

        {/* CENTER MECHANICAL ADVANTAGE INDICATOR GAUGE + UTILITY CONTROLS */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Session tally (compact unboxed) */}
          <div
            className="hidden sm:flex items-center gap-1.5 font-mono-num text-xs text-slate-400 shrink-0 whitespace-nowrap"
            title="本輪累計勝場"
          >
            <span className="text-rose-400 font-bold">{sessionScore.top}</span>
            <span>:</span>
            <span className="text-blue-400 font-bold">{sessionScore.bottom}</span>
          </div>

          {/* Tug-of-War Advantage Meter */}
          <div className="flex-1 flex flex-col gap-1">
            <div className="relative h-6 sm:h-7 w-full rounded-md bg-[#0A0C10] border border-white/15 overflow-hidden">
              {/* Red (Top) bar from left */}
              <div
                className="absolute inset-y-0 left-0 bg-[#E11D48] transition-[width] duration-75 ease-out"
                style={{ width: `${redWidthPct}%` }}
              />
              {/* Blue (Bottom) bar from right */}
              <div
                className="absolute inset-y-0 right-0 bg-[#2563EB] transition-[width] duration-75 ease-out"
                style={{ width: `${100 - redWidthPct}%` }}
              />

              {/* Center 50% calibration notch */}
              <div
                className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-white/45 z-10"
                aria-hidden="true"
              />

              {/* Moving Advantage Pointer Indicator */}
              <div
                data-testid="advantage-pointer"
                className="absolute top-0 bottom-0 -translate-x-1/2 flex items-center justify-center z-20 transition-[left] duration-75 ease-out"
                style={{ left: `${redWidthPct}%` }}
              >
                <div className="w-3.5 h-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)] flex items-center justify-center">
                  <div className="w-[2px] h-3.5 bg-[#0F1115]" />
                </div>
              </div>

              {/* Crisp center readout text over gauge */}
              <div className="absolute inset-0 z-30 flex items-center justify-between px-2.5 text-[11px] sm:text-xs font-mono-num font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                <span>紅 {lead.topTerritoryPct}%</span>
                <span
                  data-testid="advantage-label"
                  className="font-sans tracking-wide whitespace-nowrap"
                >
                  {centerAdvantageLabel}
                </span>
                <span>藍 {lead.bottomTerritoryPct}%</span>
              </div>
            </div>
          </div>

          {/* Utility Icon Buttons (Fullscreen, Mute & Pause) */}
          <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
            {fullscreenSupported && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                aria-label={isFullscreen ? '退出全螢幕' : '進入全螢幕'}
                className="w-10 h-10 rounded-lg bg-[#1F2430] hover:bg-[#2A3040] border border-white/15 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? '開啟音效' : '靜音'}
              className="w-10 h-10 rounded-lg bg-[#1F2430] hover:bg-[#2A3040] border border-white/15 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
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
                className="w-10 h-10 rounded-lg bg-[#1F2430] hover:bg-[#2A3040] border border-white/15 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* BOTTOM PLAYER READOUT (Upright for P2 Blue) */}
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-blue-300/90 whitespace-nowrap">
              藍方頻率
            </span>
            <span
              data-testid="bottom-cpm"
              className="font-mono-num text-lg sm:text-2xl font-bold text-white leading-none"
            >
              {bottomCpm}
            </span>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">
              次/分
            </span>
          </div>

          <div
            data-testid="bottom-lead"
            className={`font-mono-num text-xs sm:text-sm font-bold whitespace-nowrap ${
              lead.leader === 'bottom'
                ? 'text-blue-400'
                : lead.leader === 'top'
                  ? 'text-slate-400'
                  : 'text-slate-200'
            }`}
          >
            {bottomLeadText}
          </div>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[11px] text-slate-400">剩餘</span>
            <span
              data-testid="match-timer"
              className={`font-mono-num text-base sm:text-xl font-bold leading-none ${
                isUrgent ? 'text-amber-400' : 'text-white'
              }`}
            >
              {formattedTime}s
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
