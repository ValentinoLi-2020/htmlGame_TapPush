import { Maximize2, Minimize2, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { MatchSettings } from '../game/types';

interface TitleOverlayProps {
  settings: MatchSettings;
  sessionScore: { top: number; bottom: number; draws: number };
  muted: boolean;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onChangeDuration: (sec: number) => void;
  onToggleKo: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onResetSession: () => void;
  onStart: () => void;
}

const DURATIONS = [15, 30, 45, 60];

export function TitleOverlay({
  settings,
  sessionScore,
  muted,
  fullscreenSupported,
  isFullscreen,
  onChangeDuration,
  onToggleKo,
  onToggleMute,
  onToggleFullscreen,
  onResetSession,
  onStart,
}: TitleOverlayProps) {
  const hasSessionHistory =
    sessionScore.top > 0 || sessionScore.bottom > 0 || sessionScore.draws > 0;

  return (
    <div
      data-testid="title-overlay"
      className="fixed inset-0 z-30 flex items-center justify-center px-4 bg-[#0B0D12]/55"
    >
      <div className="w-full max-w-[460px] rounded-2xl bg-[#12151C] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.82)] p-5 sm:p-6 flex flex-col gap-4 text-slate-100">
        {/* Bespoke Inline SVG Title Emblem & Lockup */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <svg
              viewBox="0 0 48 48"
              className="w-11 h-11 shrink-0"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="44"
                height="44"
                rx="10"
                fill="#1B1F2A"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1.5"
              />
              {/* Red downward force chevron */}
              <path
                d="M12 11 L24 22 L36 11"
                fill="none"
                stroke="#F43F5E"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Blue upward force chevron */}
              <path
                d="M12 37 L24 26 L36 37"
                fill="none"
                stroke="#3B82F6"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Clash seam */}
              <line
                x1="9"
                y1="24"
                x2="39"
                y2="24"
                stroke="#F8FAFC"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
                  極限推力對決
                </h1>
                <span
                  data-testid="app-version"
                  className="font-mono-num text-xs font-semibold text-slate-400 shrink-0"
                >
                  v1.3
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                iPad 雙人上下分屏 · 運動會即時拔河
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {fullscreenSupported && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                aria-label={isFullscreen ? '退出全螢幕' : '進入全螢幕'}
                className="w-10 h-10 rounded-lg bg-[#1D222E] hover:bg-[#272D3D] border border-white/12 text-slate-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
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
              className="w-10 h-10 rounded-lg bg-[#1D222E] hover:bg-[#272D3D] border border-white/12 text-slate-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Duration Selector */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>對戰時間</span>
            <span className="font-mono-num text-slate-300">
              {settings.durationSec} 秒計時賽
            </span>
          </div>
          <div
            role="group"
            aria-label="選擇對戰時間"
            className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#0B0D12] border border-white/10"
          >
            {DURATIONS.map((sec) => {
              const active = settings.durationSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeDuration(sec)}
                  className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-mono-num font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-[#0F1115]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {sec}秒
                </button>
              );
            })}
          </div>
        </div>

        {/* KO Mode Toggle */}
        <div className="flex items-center justify-between gap-3 py-2.5 border-y border-white/10">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">
              推滿 100% 提前 KO
            </div>
            <div className="text-xs text-slate-400">
              {settings.koEnabled
                ? '領先推到底線立即完勝，否則計時結束判定'
                : '不提前結束，完整比拚至倒數歸零'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.koEnabled}
            aria-label="切換推滿提前 KO 規則"
            onClick={onToggleKo}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
              settings.koEnabled ? 'bg-amber-500' : 'bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                settings.koEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Optional Session Win Tally */}
        {hasSessionHistory && (
          <div className="flex items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-2 font-mono-num">
              <span className="text-slate-400">目前戰績</span>
              <span className="text-rose-400 font-bold">
                紅 {sessionScore.top}
              </span>
              <span className="text-slate-500">:</span>
              <span className="text-blue-400 font-bold">
                藍 {sessionScore.bottom}
              </span>
              {sessionScore.draws > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">平 {sessionScore.draws}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onResetSession}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>歸零</span>
            </button>
          </div>
        )}

        {/* Primary CTA */}
        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="w-full py-3.5 px-6 rounded-xl bg-white hover:bg-slate-100 active:scale-[0.99] text-[#0F1115] font-bold text-base sm:text-lg tracking-wide transition-all cursor-pointer whitespace-nowrap"
        >
          開始對戰
        </button>

        {/* Clean single-line control hint */}
        <p className="text-center text-[11px] text-slate-400 leading-relaxed">
          上方紅區 W 鍵 · 下方藍區 ↑ / 空白鍵 · 同側未放開新按壓無效
        </p>
      </div>
    </div>
  );
}
