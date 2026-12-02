import type { PointerEvent } from 'react';
import type { PlayerId } from '../game/types';

interface PlayerPadProps {
  player: PlayerId;
  isPressed: boolean;
  isBlockedFlash: boolean;
  validTaps: number;
  blockedTaps: number;
  territoryPct: number;
  isPlaying: boolean;
  isCountdown: boolean;
  preStartSec: number;
  isTitleDemo: boolean;
  onPadPointerDown: (
    player: PlayerId,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => void;
  onPadPointerUp: (player: PlayerId, pointerId: number) => void;
}

export function PlayerPad({
  player,
  isPressed,
  isBlockedFlash,
  validTaps,
  blockedTaps,
  territoryPct,
  isPlaying,
  isCountdown,
  preStartSec,
  isTitleDemo,
  onPadPointerDown,
  onPadPointerUp,
}: PlayerPadProps) {
  const isTop = player === 'top';

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    // Allow multi-touch independently; capture each finger so slides never stick
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in automated tests may not support capture
    }
    onPadPointerDown(player, e.pointerId, e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: PointerEvent<HTMLButtonElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe fallback
    }
    onPadPointerUp(player, e.pointerId);
  };

  const theme = isTop
    ? {
        label: '紅方 · 玩家 1',
        ariaLabel: '紅方點擊區（上方玩家）',
        keyHint: 'W 鍵',
        padReleased:
          'bg-[#BE123C]/90 border-[#FDA4AF]/75 shadow-[0_10px_0_#6B0820,0_16px_28px_rgba(0,0,0,0.45)] text-white',
        padCountdown:
          'bg-[#881337]/85 border-amber-300/70 shadow-[0_6px_0_#4C0519,0_12px_22px_rgba(0,0,0,0.4)] text-white/95',
        padPressed:
          'bg-[#F43F5E] border-white shadow-[0_2px_0_#881337,inset_0_4px_14px_rgba(255,255,255,0.35)] text-white translate-y-[8px]',
        accentText: 'text-rose-100',
        statusReleasedBg: 'text-rose-100/85',
        statusPressedBg: 'text-white',
      }
    : {
        label: '藍方 · 玩家 2',
        ariaLabel: '藍方點擊區（下方玩家）',
        keyHint: '↑ / 空白鍵',
        padReleased:
          'bg-[#1D4ED8]/90 border-[#93C5FD]/75 shadow-[0_10px_0_#112A6E,0_16px_28px_rgba(0,0,0,0.45)] text-white',
        padCountdown:
          'bg-[#1E3A8A]/85 border-amber-300/70 shadow-[0_6px_0_#172554,0_12px_22px_rgba(0,0,0,0.4)] text-white/95',
        padPressed:
          'bg-[#3B82F6] border-white shadow-[0_2px_0_#1E3A8A,inset_0_4px_14px_rgba(255,255,255,0.35)] text-white translate-y-[8px]',
        accentText: 'text-blue-100',
        statusReleasedBg: 'text-blue-100/85',
        statusPressedBg: 'text-white',
      };

  const countdownHeadline = preStartSec > 1 ? '各就各位' : '預備——';
  const padVisualClass = isCountdown
    ? theme.padCountdown
    : isPressed
      ? theme.padPressed
      : theme.padReleased;

  return (
    <button
      type="button"
      data-testid={`pad-${player}`}
      data-pressed={isPressed ? 'true' : 'false'}
      data-taps={validTaps}
      data-blocked={blockedTaps}
      aria-label={theme.ariaLabel}
      aria-pressed={isPressed}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onLostPointerCapture={handlePointerUpOrCancel}
      style={{
        paddingBottom: isTop
          ? 'max(46px, calc(env(safe-area-inset-top, 0px) + 32px))'
          : 'max(46px, calc(env(safe-area-inset-bottom, 0px) + 32px))',
      }}
      className={`relative w-full h-full flex flex-col items-center justify-end pt-2.5 sm:pt-4 px-2.5 sm:px-5 outline-none focus-visible:ring-4 focus-visible:ring-amber-400 cursor-pointer touch-none select-none ${
        isTop ? 'rotate-180' : ''
      }`}
    >
      {/* Tactile Arcade Mechanical Push-Plate */}
      <div
        className={`arcade-pad relative w-full max-w-[540px] h-full max-h-[220px] sm:max-h-[280px] min-h-[120px] rounded-2xl border-2 flex flex-col items-center justify-between px-3.5 sm:px-6 py-3 sm:py-4 pointer-events-none ${padVisualClass} ${
          isBlockedFlash ? 'animate-blocked-shake ring-4 ring-amber-400' : ''
        }`}
      >
        {/* Top Row: Player Identity & Tap Counter */}
        <div className="w-full flex items-center justify-between text-[11px] sm:text-sm font-medium tracking-wide gap-2">
          <span className="font-bold text-white whitespace-nowrap truncate">
            {theme.label}
          </span>
          <div className="flex items-center gap-1.5 font-mono-num text-white/90 whitespace-nowrap shrink-0">
            <span>
              {isCountdown
                ? `倒數 ${Math.max(1, Math.ceil(preStartSec))}s`
                : isPlaying
                  ? `${validTaps} 次`
                  : isTitleDemo
                    ? '手感測試'
                    : `${validTaps} 次`}
            </span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span>{territoryPct}%</span>
          </div>
        </div>

        {/* Center Mechanical Switch State Signifier (Unmistakable Press vs Release vs Ready) */}
        <div className="flex flex-col items-center justify-center gap-1.5 my-auto">
          <div className="flex items-center gap-2 sm:gap-3">
            {!isCountdown && (
              <svg
                viewBox="0 0 36 36"
                className="w-7 h-7 sm:w-10 sm:h-10 shrink-0"
                aria-hidden="true"
              >
                {isPressed ? (
                  <>
                    <rect
                      x="4"
                      y="22"
                      width="28"
                      height="9"
                      rx="3"
                      fill="rgba(15,17,21,0.45)"
                    />
                    <rect
                      x="6"
                      y="15"
                      width="24"
                      height="12"
                      rx="3"
                      fill="#FFFFFF"
                    />
                    <path
                      d="M18 5 L18 12 M13 9 L18 13.5 L23 9"
                      stroke="#FFFFFF"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </>
                ) : (
                  <>
                    <rect
                      x="4"
                      y="23"
                      width="28"
                      height="8"
                      rx="3"
                      fill="rgba(15,17,21,0.4)"
                    />
                    <rect
                      x="6"
                      y="9"
                      width="24"
                      height="15"
                      rx="3"
                      fill="rgba(255,255,255,0.22)"
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                    />
                    <path
                      d="M18 20 L18 13 M13 16 L18 12 L23 16"
                      stroke="#FFFFFF"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </>
                )}
              </svg>
            )}
            <span
              className={`font-display text-2xl sm:text-5xl font-extrabold tracking-tight leading-none whitespace-nowrap ${
                isCountdown ? 'text-amber-200' : ''
              }`}
            >
              {isCountdown
                ? countdownHeadline
                : isPressed
                  ? '施力猛拉中'
                  : '點擊拉繩'}
            </span>
          </div>

          <div className="h-4 sm:h-5 flex items-center justify-center max-w-full">
            {isCountdown ? (
              <span
                className={`text-[11px] sm:text-sm font-bold tracking-wide whitespace-nowrap truncate ${
                  isBlockedFlash ? 'text-amber-300' : 'text-amber-100/90'
                }`}
              >
                {isBlockedFlash
                  ? '等待裁判哨音！請勿偷跑'
                  : preStartSec > 1
                    ? '雙手就位 · 等待吹哨開戰'
                    : '即將吹哨 · 準備全力開拉'}
              </span>
            ) : isBlockedFlash ? (
              <span className="text-[11px] sm:text-sm font-bold text-amber-200 tracking-wide whitespace-nowrap truncate">
                單鍵鎖定：請先完全放開再拉
              </span>
            ) : (
              <span
                className={`text-[11px] sm:text-sm font-semibold tracking-wide whitespace-nowrap truncate ${
                  isPressed ? theme.statusPressedBg : theme.statusReleasedBg
                }`}
              >
                {isPressed
                  ? '已發力拉扯 · 放開換把再拉'
                  : '雙手待命 · 輪流放開點擊'}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Row: Subtle mechanical control hint & blocked count */}
        <div className="w-full flex items-center justify-between text-[10px] sm:text-xs text-white/75 gap-2">
          <span className="whitespace-nowrap">鍵盤 {theme.keyHint}</span>
          <span className="font-mono-num whitespace-nowrap">
            {isCountdown
              ? '哨響解鎖'
              : blockedTaps > 0
                ? `未釋放攔截 ${blockedTaps}`
                : '單鍵即時偵測'}
          </span>
        </div>
      </div>
    </button>
  );
}
