import { Pause, Volume2, VolumeX } from 'lucide-react';
import type { LeadStats } from '../game/types';

interface CenterHudProps {
  topCpm: number;
  bottomCpm: number;
  remainingSec: number;
  lead: LeadStats;
  sessionScore: { top: number; bottom: number; draws: number };
  muted: boolean;
  isPlaying: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export function CenterHud({
  topCpm,
  bottomCpm,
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

  const topLeadText =
    lead.leader === 'top'
      ? `領先 +${lead.leadMarginPct}%`
      : lead.leader === 'bottom'
        ? `落後 -${lead.leadMarginPct}%`
        : '平手 0%';

  const bottomLeadText =
    lead.leader === 'bottom'
      ? `領先 +${lead.leadMarginPct}%`
      : lead.leader === 'top'
        ? `落後 -${lead.leadMarginPct}%`
        : '平手 0%';

  return (
    <section
      aria-label="對戰即時數據與優勢指標"
      data-testid="center-hud"
      className="relative z-20 w-full bg-[#10131A]/76 border-y border-white/15 px-2.5 sm:px-5 py-1.5 pointer-events-none select-none"
    >
      <div className="max-w-[760px] mx-auto flex flex-col gap-1">
        {/* TOP PLAYER READOUT (Rotated 180deg for tabletop opponent) */}
        <div className="rotate-180 flex items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-semibold text-rose-300/90 whitespace-nowrap">
              紅方
            </span>
            <span
              data-testid="top-cpm"
              className="font-mono-num text-base sm:text-xl font-bold text-white leading-none"
            >
              {topCpm}
            </span>
            <span className="text-[10px] text-slate-400 whitespace-nowrap">
              次/分
            </span>
          </div>

          <div
            data-testid="top-lead"
            className={`font-mono-num text-[11px] sm:text-xs font-bold whitespace-nowrap ${
              lead.leader === 'top'
                ? 'text-rose-400'
                : lead.leader === 'bottom'
                  ? 'text-slate-400'
                  : 'text-slate-200'
            }`}
          >
            {topLeadText}
          </div>

          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="hidden sm:inline text-[10px] text-slate-400">剩餘</span>
            <span
              className={`font-mono-num text-sm sm:text-lg font-bold leading-none ${
                isUrgent ? 'text-amber-400' : 'text-white'
              }`}
            >
              {formattedTime}s
            </span>
          </div>
        </div>

        {/* SLIM MECHANICAL ADVANTAGE GAUGE + MUTE/PAUSE */}
        <div className="flex items-center gap-2">
          <div
            className="hidden sm:flex items-center gap-1 font-mono-num text-xs text-slate-400 shrink-0 whitespace-nowrap"
            title="本輪累計勝場"
          >
            <span className="text-rose-400 font-bold">{sessionScore.top}</span>
            <span>:</span>
            <span className="text-blue-400 font-bold">{sessionScore.bottom}</span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="relative h-5 sm:h-6 w-full rounded bg-[#090B10]/85 border border-white/15 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#E11D48] transition-[width] duration-75 ease-out"
                style={{ width: `${redWidthPct}%` }}
              />
              <div
                className="absolute inset-y-0 right-0 bg-[#2563EB] transition-[width] duration-75 ease-out"
                style={{ width: `${100 - redWidthPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-white/45 z-10"
                aria-hidden="true"
              />
              <div
                data-testid="advantage-pointer"
                className="absolute top-0 bottom-0 -translate-x-1/2 flex items-center justify-center z-20 transition-[left] duration-75 ease-out"
                style={{ left: `${redWidthPct}%` }}
              >
                <div className="w-2.5 h-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)] flex items-center justify-center">
                  <div className="w-[1.5px] h-3 bg-[#0F1115]" />
                </div>
              </div>

              <div className="absolute inset-0 z-30 flex items-center justify-between px-2 text-[10px] sm:text-xs font-mono-num font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                <span>{lead.topTerritoryPct}%</span>
                <span>{lead.bottomTerritoryPct}%</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? '開啟音效' : '靜音'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#1C212D]/90 hover:bg-[#272E3E] border border-white/15 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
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
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#1C212D]/90 hover:bg-[#272E3E] border border-white/15 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* BOTTOM PLAYER READOUT (Upright) */}
        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-semibold text-blue-300/90 whitespace-nowrap">
              藍方
            </span>
            <span
              data-testid="bottom-cpm"
              className="font-mono-num text-base sm:text-xl font-bold text-white leading-none"
            >
              {bottomCpm}
            </span>
            <span className="text-[10px] text-slate-400 whitespace-nowrap">
              次/分
            </span>
          </div>

          <div
            data-testid="bottom-lead"
            className={`font-mono-num text-[11px] sm:text-xs font-bold whitespace-nowrap ${
              lead.leader === 'bottom'
                ? 'text-blue-400'
                : lead.leader === 'top'
                  ? 'text-slate-400'
                  : 'text-slate-200'
            }`}
          >
            {bottomLeadText}
          </div>

          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="hidden sm:inline text-[10px] text-slate-400">剩餘</span>
            <span
              data-testid="match-timer"
              className={`font-mono-num text-sm sm:text-lg font-bold leading-none ${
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
