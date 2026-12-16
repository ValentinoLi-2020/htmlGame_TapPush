import { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCw, Trophy } from 'lucide-react';
import { drawAvatar, type EyeKind, type MouthKind } from '../game/pixelArt';
import type { MatchResult, PlayerId, TempoSample } from '../game/types';

interface ResultsModalProps {
  result: MatchResult;
  sessionScore: { top: number; bottom: number; draws: number };
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

function ResultAvatar({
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
    const ctx = ref.current?.getContext('2d');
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
      className="w-9 h-9 pixelated bg-[#fff5e4] border-2 border-[#16121e] shrink-0"
      aria-hidden="true"
    />
  );
}

function TempoChart({ samples }: { samples: TempoSample[] }) {
  const width = 460;
  const height = 96;
  const padX = 10;
  const padY = 12;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const safeSamples =
    samples.length >= 2
      ? samples
      : [
          { sec: 0, topCpm: 0, bottomCpm: 0, position: 0 },
          {
            sec: 1,
            topCpm: samples[0]?.topCpm ?? 0,
            bottomCpm: samples[0]?.bottomCpm ?? 0,
            position: 0,
          },
        ];

  const maxSec = Math.max(1, safeSamples[safeSamples.length - 1].sec);
  const maxCpm = Math.max(
    120,
    ...safeSamples.map((s) => Math.max(s.topCpm, s.bottomCpm)),
  );

  const toX = (sec: number) => padX + (sec / maxSec) * plotW;
  const toY = (cpm: number) => padY + plotH - (cpm / maxCpm) * plotH;

  const buildPath = (key: 'topCpm' | 'bottomCpm') =>
    safeSamples
      .map(
        (s, idx) =>
          `${idx === 0 ? 'M' : 'L'}${toX(s.sec).toFixed(1)},${toY(s[key]).toFixed(1)}`,
      )
      .join(' ');

  return (
    <div className="w-full flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs text-[#4b3f5e]">
        <span>手速頻率走勢（次/分）</span>
        <div className="flex items-center gap-3 font-mono-num">
          <span className="text-[#e8383d] font-bold">紅隊</span>
          <span className="text-[#2f6fe0] font-bold">藍隊</span>
          <span>峰值 {Math.round(maxCpm)}</span>
        </div>
      </div>
      <div className="w-full bg-[#241d31] border-2 border-[#16121e] p-1.5">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-20 overflow-visible"
          role="img"
          aria-label="雙方點擊頻率隨時間變化折線圖"
        >
          <line
            x1={padX}
            y1={padY}
            x2={width - padX}
            y2={padY}
            stroke="rgba(255,255,255,0.14)"
            strokeDasharray="4 4"
          />
          <line
            x1={padX}
            y1={padY + plotH / 2}
            x2={width - padX}
            y2={padY + plotH / 2}
            stroke="rgba(255,255,255,0.14)"
            strokeDasharray="4 4"
          />
          <line
            x1={padX}
            y1={padY + plotH}
            x2={width - padX}
            y2={padY + plotH}
            stroke="rgba(255,255,255,0.28)"
          />
          <path
            d={buildPath('bottomCpm')}
            fill="none"
            stroke="#6cb2ff"
            strokeWidth="3"
            strokeLinejoin="miter"
          />
          <path
            d={buildPath('topCpm')}
            fill="none"
            stroke="#ff6b72"
            strokeWidth="3"
            strokeLinejoin="miter"
          />
        </svg>
      </div>
    </div>
  );
}

export function ResultsModal({
  result,
  sessionScore,
  onPlayAgain,
  onBackToTitle,
}: ResultsModalProps) {
  const [flipped, setFlipped] = useState(false);
  const [canRematch, setCanRematch] = useState(false);

  // Brief lockout prevents accidental rematch taps right as the modal opens
  useEffect(() => {
    const timer = window.setTimeout(() => setCanRematch(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  const winnerHeading =
    result.winner === 'top'
      ? '紅隊獲勝！( ≧▽≦ )'
      : result.winner === 'bottom'
        ? '藍隊獲勝！( ≧▽≦ )'
        : '雙方平手！( - _ - )';

  const winnerAccent =
    result.winner === 'top'
      ? 'text-[#e8383d]'
      : result.winner === 'bottom'
        ? 'text-[#2f6fe0]'
        : 'text-[#b57900]';

  const reasonSummary =
    result.reason === 'ko'
      ? `拉進泥坑提前 KO · 用時 ${result.elapsedSec} 秒`
      : result.reason === 'draw'
        ? `${result.durationSec} 秒激戰勢均力敵`
        : `${result.durationSec} 秒時間到判定 · 領先 ${result.leadMarginPct}%`;

  const players = [
    {
      key: 'top' as const,
      name: '紅隊（左）',
      isWinner: result.winner === 'top',
      isLoser: result.winner === 'bottom',
      accent: 'text-[#c92028]',
      cardBg:
        result.winner === 'top'
          ? 'bg-[#ffe4e4] border-[#e8383d]'
          : 'bg-[#f4e4c4] border-[#16121e]',
      stats: result.top,
    },
    {
      key: 'bottom' as const,
      name: '藍隊（右）',
      isWinner: result.winner === 'bottom',
      isLoser: result.winner === 'top',
      accent: 'text-[#1c52ba]',
      cardBg:
        result.winner === 'bottom'
          ? 'bg-[#e1efff] border-[#2f6fe0]'
          : 'bg-[#f4e4c4] border-[#16121e]',
      stats: result.bottom,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="對戰結算報告"
      data-testid="results-modal"
      className="fixed inset-0 z-40 bg-[#16121e]/78 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div
        className={`pixel-card w-full max-w-[560px] bg-[#fff5e4] text-[#16121e] p-4 sm:p-5 flex flex-col gap-3.5 transition-transform duration-200 my-auto ${
          flipped ? 'rotate-180' : ''
        }`}
      >
        {/* Header: Winner & Tabletop Flip Button */}
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b-[3px] border-[#16121e]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#594b6e] font-mono-num">
              <span>{reasonSummary}</span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-[#16121e]">
                戰績 紅{sessionScore.top} : 藍{sessionScore.bottom}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Trophy className={`w-6 h-6 sm:w-7 sm:h-7 shrink-0 ${winnerAccent}`} />
              <h2
                data-testid="winner-heading"
                className={`font-pixel text-2xl sm:text-3xl font-bold tracking-tight leading-none ${winnerAccent}`}
              >
                {winnerHeading}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="翻轉結算畫面給對面玩家查看"
            className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#e6dcc8] hover:bg-[#f0e6d2] text-xs font-bold text-[#16121e] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>翻轉</span>
          </button>
        </div>

        {/* Side-by-Side Head-to-Head Metrics */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {players.map((p) => (
            <div
              key={p.key}
              data-testid={`result-${p.key}`}
              className={`border-[3px] p-2.5 sm:p-3.5 flex flex-col gap-2.5 ${p.cardBg}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <ResultAvatar
                    team={p.key}
                    eye={p.isWinner ? 'happy' : p.isLoser ? 'spiral' : 'tired'}
                    mouth={p.isWinner ? 'happy' : p.isLoser ? 'open' : 'flat'}
                  />
                  <div className="min-w-0">
                    <div className={`text-xs sm:text-sm font-bold truncate ${p.accent}`}>
                      {p.name}
                    </div>
                    <div className="text-[11px] text-[#594b6e]">
                      {p.isWinner
                        ? '( ≧▽≦ ) WIN!'
                        : p.isLoser
                          ? '(@ Д @) 滿頭泥巴'
                          : '( - _ - ) 平手'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary KPIs: Average & Peak CPM */}
              <div className="grid grid-cols-2 gap-1.5 pt-2 border-t-2 border-[#16121e]/20">
                <div>
                  <div className="text-[10px] sm:text-[11px] text-[#594b6e]">平均手速</div>
                  <div
                    data-testid={`result-${p.key}-avg-cpm`}
                    className="font-mono-num text-lg sm:text-2xl font-bold text-[#16121e] leading-tight mt-0.5"
                  >
                    {p.stats.avgCpm}
                  </div>
                  <div className="text-[10px] text-[#594b6e]">次/分</div>
                </div>
                <div>
                  <div className="text-[10px] sm:text-[11px] text-[#594b6e]">最高手速</div>
                  <div
                    data-testid={`result-${p.key}-peak-cpm`}
                    className="font-mono-num text-lg sm:text-2xl font-bold text-[#c96f00] leading-tight mt-0.5"
                  >
                    {p.stats.peakCpm}
                  </div>
                  <div className="text-[10px] text-[#594b6e]">次/分</div>
                </div>
              </div>

              {/* Secondary Breakdown */}
              <div className="flex flex-col gap-1 pt-2 border-t-2 border-[#16121e]/20 text-[11px] sm:text-xs font-mono-num text-[#3a304d]">
                <div className="flex items-center justify-between">
                  <span>有效拍擊</span>
                  <span className="font-bold text-[#16121e]">{p.stats.validTaps} 次</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>最終領地</span>
                  <span className="font-bold text-[#16121e]">
                    {p.stats.finalTerritoryPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>卡住攔截</span>
                  <span>{p.stats.blockedTaps} 次</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Center-Positioned Action Controls */}
        <div data-testid="results-actions" className="flex items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            disabled={!canRematch}
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayAgain();
            }}
            className={`pixel-btn flex-1 py-2.5 px-4 font-pixel font-bold text-base sm:text-lg inline-flex items-center justify-center gap-2 whitespace-nowrap ${
              canRematch
                ? 'bg-[#ffd23f] hover:bg-[#ffe14d] text-[#16121e] cursor-pointer'
                : 'bg-[#d4c8b4] text-[#6d627d] cursor-not-allowed'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            <span>{canRematch ? '再戰一局！' : '結算完成…'}</span>
          </button>
          <button
            type="button"
            disabled={!canRematch}
            onClick={(e) => {
              e.currentTarget.blur();
              onBackToTitle();
            }}
            className={`pixel-btn py-2.5 px-4 font-bold text-sm whitespace-nowrap ${
              canRematch
                ? 'bg-[#e6dcc8] hover:bg-[#f0e6d2] text-[#16121e] cursor-pointer'
                : 'bg-[#d4c8b4] text-[#6d627d] cursor-not-allowed'
            }`}
          >
            調整設定
          </button>
        </div>

        {/* Tempo Sparkline Graph */}
        <TempoChart samples={result.tempoHistory} />
      </div>
    </div>
  );
}
