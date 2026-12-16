import { useEffect, useRef } from 'react';
import { Maximize2, Minimize2, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { drawAvatar } from '../game/pixelArt';
import type { MatchSettings, PlayerId } from '../game/types';

interface TitleOverlayProps {
  settings: MatchSettings;
  sessionScore: { top: number; bottom: number; draws: number };
  faceToFace: boolean;
  muted: boolean;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onChangeDuration: (sec: number) => void;
  onToggleKo: () => void;
  onToggleFaceToFace: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onResetSession: () => void;
  onStart: () => void;
}

const DURATIONS = [15, 30, 45, 60];

function MiniAvatar({ team }: { team: PlayerId }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 20, 20);
    ctx.imageSmoothingEnabled = false;
    drawAvatar(ctx, team, team === 'top' ? 'angry' : 'ready', team === 'top' ? 'grit' : 'omega');
  }, [team]);
  return (
    <canvas
      ref={ref}
      width={20}
      height={20}
      className="w-10 h-10 pixelated bg-[#fff5e4] border-2 border-[#16121e]"
      aria-hidden="true"
    />
  );
}

export function TitleOverlay({
  settings,
  sessionScore,
  faceToFace,
  muted,
  fullscreenSupported,
  isFullscreen,
  onChangeDuration,
  onToggleKo,
  onToggleFaceToFace,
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
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#16121e]/72 overflow-y-auto"
    >
      <div className="pixel-card w-full max-w-[490px] bg-[#fff5e4] text-[#16121e] p-4 sm:p-5 flex flex-col gap-3.5 my-auto">
        {/* Retro Sports-Day Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b-[3px] border-[#16121e]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center -space-x-1 shrink-0">
              <MiniAvatar team="top" />
              <MiniAvatar team="bottom" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h1 className="font-pixel text-2xl sm:text-3xl font-bold text-[#e8383d] leading-tight drop-shadow-[2px_2px_0_#16121e]">
                  熱血拔河對決
                </h1>
                <span
                  data-testid="app-version"
                  className="font-mono-num text-xs px-1.5 py-0.5 bg-[#16121e] text-[#ffe14d] shrink-0"
                >
                  v2.0
                </span>
              </div>
              <p className="text-xs text-[#4b3f5e] mt-0.5 truncate">
                極限推力對決 · 16-bit 運動會拔河賽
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
                className="pixel-btn w-9 h-9 bg-[#e6dcc8] hover:bg-[#f0e6d2] text-[#16121e] flex items-center justify-center cursor-pointer"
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
              className="pixel-btn w-9 h-9 bg-[#e6dcc8] hover:bg-[#f0e6d2] text-[#16121e] flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Kid-Friendly Kaomoji Rules Card */}
        <div className="bg-[#f4e4c4] border-2 border-[#16121e] p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs leading-snug">
          <div className="flex items-center gap-1.5">
            <span className="px-1 bg-[#e8383d] text-white border border-[#16121e]">拍下</span>
            <span>用力拉！( ◣皿◢ )</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1 bg-[#2f6fe0] text-white border border-[#16121e]">放開</span>
            <span>站起換把 ( ｀・ω・´ )</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1 bg-[#ffd23f] text-[#16121e] border border-[#16121e]">規則</span>
            <span>沒放開又按無效 ( °_°; )!</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1 bg-[#469e43] text-white border border-[#16121e]">提示</span>
            <span>手指放框內，別碰螢幕邊邊</span>
          </div>
        </div>

        {/* Duration Selector */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#4b3f5e]">
            <span>比賽時間</span>
            <span className="font-mono-num text-[#16121e] font-bold">
              {settings.durationSec} 秒計時賽
            </span>
          </div>
          <div
            role="group"
            aria-label="選擇對戰時間"
            className="grid grid-cols-4 gap-2"
          >
            {DURATIONS.map((sec) => {
              const active = settings.durationSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeDuration(sec)}
                  className={`pixel-btn py-1.5 px-2 text-xs sm:text-sm font-mono-num font-bold whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#ffd23f] text-[#16121e]'
                      : 'bg-[#e6dcc8] hover:bg-[#f0e6d2] text-[#3a304d]'
                  }`}
                >
                  {sec}秒
                </button>
              );
            })}
          </div>
        </div>

        {/* Face-to-Face & KO Mode Switches */}
        <div className="flex flex-col gap-2 py-2 border-y-2 border-[#16121e]/25">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#16121e]">
                對坐雙人模式（上方旋轉 180°）
              </div>
              <div className="text-[11px] text-[#594b6e]">
                {faceToFace
                  ? '手機／平板放桌上對面玩最順手'
                  : '正向顯示 · 適合電腦鍵盤或並肩一起玩'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={faceToFace}
              aria-label="切換對坐雙人模式"
              onClick={onToggleFaceToFace}
              className={`pixel-btn px-3 py-1 text-xs font-bold shrink-0 cursor-pointer ${
                faceToFace
                  ? 'bg-[#469e43] text-white'
                  : 'bg-[#d4c8b4] text-[#3a304d]'
              }`}
            >
              {faceToFace ? '開啟' : '關閉'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#16121e]">
                拉進泥坑提前 KO
              </div>
              <div className="text-[11px] text-[#594b6e]">
                {settings.koEnabled
                  ? '把對手拉滿 100% 立即掉進泥坑分勝負'
                  : '不提前結束，完整拔河到時間歸零'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.koEnabled}
              aria-label="切換推滿提前 KO 規則"
              onClick={onToggleKo}
              className={`pixel-btn px-3 py-1 text-xs font-bold shrink-0 cursor-pointer ${
                settings.koEnabled
                  ? 'bg-[#e8383d] text-white'
                  : 'bg-[#d4c8b4] text-[#3a304d]'
              }`}
            >
              {settings.koEnabled ? '開啟' : '關閉'}
            </button>
          </div>
        </div>

        {/* Optional Session Win Tally */}
        {hasSessionHistory && (
          <div className="flex items-center justify-between text-xs bg-[#241d31] text-white px-3 py-1.5 border-2 border-[#16121e]">
            <div className="flex items-center gap-2 font-mono-num">
              <span className="text-slate-300">目前戰績</span>
              <span className="text-[#ff6b72] font-bold">紅 {sessionScore.top}</span>
              <span className="text-slate-400">:</span>
              <span className="text-[#6cb2ff] font-bold">藍 {sessionScore.bottom}</span>
              {sessionScore.draws > 0 && (
                <span className="text-slate-300">· 平 {sessionScore.draws}</span>
              )}
            </div>
            <button
              type="button"
              onClick={onResetSession}
              className="inline-flex items-center gap-1 text-[#ffe14d] hover:text-white cursor-pointer whitespace-nowrap"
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
          className="pixel-btn w-full py-3 px-6 bg-[#ffd23f] hover:bg-[#ffe14d] text-[#16121e] font-pixel font-bold text-lg sm:text-xl tracking-wider cursor-pointer whitespace-nowrap"
        >
          開始對戰！
        </button>

        {/* Keyboard control hint */}
        <p className="text-center text-[11px] text-[#594b6e]">
          紅隊（左）：W 鍵 ／ 藍隊（右）：↑ 或空白鍵 ／ P 鍵暫停
        </p>
      </div>
    </div>
  );
}
