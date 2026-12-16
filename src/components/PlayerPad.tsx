import { useEffect, useRef, type PointerEvent } from 'react';
import {
  drawAvatar,
  type EyeKind,
  type MouthKind,
} from '../game/pixelArt';
import type { PlayerId } from '../game/types';

interface PlayerPadProps {
  player: PlayerId;
  rotated: boolean;
  isPressed: boolean;
  isBlockedFlash: boolean;
  cpm: number;
  leadText: string;
  isLeading: boolean;
  isLosingHard: boolean;
  validTaps: number;
  blockedTaps: number;
  territoryPct: number;
  isPlaying: boolean;
  isCountdown: boolean;
  preStartSec: number;
  winner: PlayerId | 'draw' | null;
  onPadPointerDown: (
    player: PlayerId,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => void;
  onPadPointerUp: (player: PlayerId, pointerId: number) => void;
}

function PixelAvatar({
  team,
  eye,
  mouth,
}: {
  team: PlayerId;
  eye: EyeKind;
  mouth: MouthKind;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 20, 20);
    ctx.imageSmoothingEnabled = false;
    drawAvatar(ctx, team, eye, mouth);
  }, [team, eye, mouth]);

  return (
    <canvas
      ref={ref}
      width={20}
      height={20}
      className="w-10 h-10 sm:w-12 sm:h-12 pixelated shrink-0 bg-[#fff5e4] border-2 border-[#16121e]"
      aria-hidden="true"
    />
  );
}

export function PlayerPad({
  player,
  rotated,
  isPressed,
  isBlockedFlash,
  cpm,
  leadText,
  isLeading,
  isLosingHard,
  validTaps,
  blockedTaps,
  territoryPct,
  isPlaying,
  isCountdown,
  preStartSec,
  winner,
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

  // Pick live kaomoji avatar expression matching the stage athlete
  let eye: EyeKind = 'ready';
  let mouth: MouthKind = 'omega';
  if (winner !== null) {
    if (winner === 'draw') {
      eye = 'tired';
      mouth = 'flat';
    } else if (winner === player) {
      eye = 'happy';
      mouth = 'happy';
    } else {
      eye = 'spiral';
      mouth = 'open';
    }
  } else if (isBlockedFlash) {
    eye = 'blocked';
    mouth = 'flat';
  } else if (isPlaying && isLosingHard) {
    eye = 'tears';
    mouth = 'open';
  } else if (isPlaying && cpm >= 250 && isPressed) {
    eye = 'fever';
    mouth = 'grit';
  } else if (isPlaying && isPressed) {
    eye = 'angry';
    mouth = 'grit';
  }

  // Red team stands on screen-LEFT; Blue team stands on screen-RIGHT.
  // When top pad is rotated 180°, local '▶' points screen-LEFT!
  const arrowGlyph = isTop ? (rotated ? '▶' : '◀') : '▶';

  const theme = isTop
    ? {
        teamLabel: '紅隊（左邊）',
        ariaLabel: '紅方點擊區（上方玩家）',
        keyHint: 'W 鍵',
        padReleased:
          'bg-[#d93038] border-[#16121e] shadow-[inset_0_4px_0_#ff8f86,inset_0_-4px_0_#911822,0_7px_0_#16121e] text-white',
        padCountdown:
          'bg-[#9e222b] border-[#16121e] shadow-[inset_0_3px_0_#ffd23f,0_5px_0_#16121e] text-amber-100',
        padPressed:
          'bg-[#ff4b52] border-[#16121e] shadow-[inset_0_4px_0_#b51c26,0_1px_0_#16121e] text-white translate-y-[6px]',
        badgeBg: 'bg-[#8f1822]',
      }
    : {
        teamLabel: '藍隊（右邊）',
        ariaLabel: '藍方點擊區（下方玩家）',
        keyHint: '↑ / 空白鍵',
        padReleased:
          'bg-[#2a65d4] border-[#16121e] shadow-[inset_0_4px_0_#8fc4ff,inset_0_-4px_0_#183a87,0_7px_0_#16121e] text-white',
        padCountdown:
          'bg-[#1e4394] border-[#16121e] shadow-[inset_0_3px_0_#ffd23f,0_5px_0_#16121e] text-amber-100',
        padPressed:
          'bg-[#4084ff] border-[#16121e] shadow-[inset_0_4px_0_#1a3f99,0_1px_0_#16121e] text-white translate-y-[6px]',
        badgeBg: 'bg-[#173780]',
      };

  const isFever = isPlaying && cpm >= 250 && isPressed;
  const countdownHeadline = preStartSec > 1 ? '各就各位！' : '預備——！';

  let headline = '拍下去拉！';
  let subHint = '拍一下拉一下 · 放開換把';
  if (winner !== null) {
    headline =
      winner === 'draw'
        ? '平手！( - _ - )'
        : winner === player
          ? '耶！贏啦！( ≧▽≦ )'
          : '掉進泥坑啦 (@ Д @)';
    subHint = '等待結算畫面…';
  } else if (isCountdown) {
    headline = countdownHeadline;
    subHint = isBlockedFlash ? '偷跑啦！等裁判開槍！' : '手放好 · 聽槍聲再猛拍！';
  } else if (isBlockedFlash) {
    headline = '先放開手！( °_°; )!';
    subHint = '單鍵鎖定：手還沒放開不能連按喔';
  } else if (isFever) {
    headline = '爆氣猛拉！╬';
    subHint = '火力全開！放開立刻再拍！';
  } else if (isPressed) {
    headline = '用力拉！( ◣皿◢ )';
    subHint = '拉住囉！快放開換把再拉';
  }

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
      className={`relative w-full h-full flex items-center justify-center px-3.5 sm:px-7 py-2 sm:py-3 outline-none focus-visible:ring-4 focus-visible:ring-[#ffd23f] cursor-pointer touch-none select-none ${
        rotated ? 'rotate-180' : ''
      }`}
    >
      {/* Chunky 16-bit Pixel Push-Plate */}
      <div
        className={`arcade-pad relative w-full max-w-[600px] h-full max-h-[210px] min-h-[104px] border-[3px] flex flex-col justify-between px-3 sm:px-5 py-2 sm:py-3 pointer-events-none ${padVisualClass} ${
          isBlockedFlash ? 'animate-blocked-shake ring-4 ring-[#ffd23f]' : ''
        }`}
      >
        {/* Top Row: Avatar + Team Direction + Live CPM & Lead */}
        <div className="w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelAvatar team={player} eye={eye} mouth={mouth} />
            <div className="flex flex-col items-start min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                <span>{theme.teamLabel}</span>
                <span
                  className="inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] bg-[#ffd23f] text-[#16121e] border-2 border-[#16121e]"
                  aria-hidden="true"
                >
                  {arrowGlyph}
                </span>
              </div>
              <span
                data-testid={`${player}-lead`}
                className={`text-[11px] sm:text-xs font-mono-num mt-0.5 whitespace-nowrap ${
                  isLeading ? 'text-[#ffe14d]' : 'text-white/85'
                }`}
              >
                {leadText}
              </span>
            </div>
          </div>

          {/* Live CPM & Taps badge */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`px-2 py-1 border-2 border-[#16121e] ${theme.badgeBg} flex items-baseline gap-1`}
            >
              <span
                data-testid={`${player}-cpm`}
                className="font-mono-num text-base sm:text-2xl font-bold text-[#ffe14d] leading-none"
              >
                {cpm}
              </span>
              <span className="text-[10px] sm:text-xs text-white/85 whitespace-nowrap">
                次/分
              </span>
            </div>
          </div>
        </div>

        {/* Center Headline (Huge Kid-Readable Action Cue) */}
        <div className="flex flex-col items-center justify-center my-auto py-0.5">
          <span
            className={`font-pixel text-xl sm:text-4xl font-bold tracking-wide leading-tight whitespace-nowrap drop-shadow-[2px_2px_0_#16121e] ${
              isCountdown || isBlockedFlash || isFever ? 'text-[#ffe14d]' : 'text-white'
            }`}
          >
            {headline}
          </span>
          <span className="text-[11px] sm:text-xs text-white/90 truncate max-w-full mt-0.5 drop-shadow-[1px_1px_0_#16121e]">
            {subHint}
          </span>
        </div>

        {/* Bottom Row: Key Hint & Tap Counter */}
        <div className="w-full flex items-center justify-between text-[10px] sm:text-xs text-white/85 gap-2">
          <span className="whitespace-nowrap">鍵盤 {theme.keyHint}</span>
          <span className="font-mono-num whitespace-nowrap">
            {isCountdown
              ? `倒數 ${Math.max(1, Math.ceil(preStartSec))} 秒`
              : `${validTaps} 次 · ${territoryPct}%${blockedTaps > 0 ? ` · 鎖住 ${blockedTaps}` : ''}`}
          </span>
        </div>
      </div>
    </button>
  );
}
