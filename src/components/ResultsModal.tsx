import { useEffect, useState } from 'react';
import { RefreshCw, RotateCw, Trophy } from 'lucide-react';
import type { MatchResult, TempoSample } from '../game/types';

interface ResultsModalProps {
  result: MatchResult;
  sessionScore: { top: number; bottom: number; draws: number };
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

function TempoChart({ samples }: { samples: TempoSample[] }) {
  const width = 460;
  const height = 108;
  const padX = 12;
  const padY = 14;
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
    <div className="w-full flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>頻率走勢（次/分）</span>
        <div className="flex items-center gap-3 font-mono-num">
          <span className="text-rose-400">紅方</span>
          <span className="text-blue-400">藍方</span>
          <span>峰值刻度 {Math.round(maxCpm)}</span>
        </div>
      </div>
      <div className="w-full rounded-xl bg-[#0B0D12] border border-white/10 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-24 overflow-visible"
          role="img"
          aria-label="雙方點擊頻率隨時間變化折線圖"
        >
          {/* Horizontal guide lines */}
          <line
            x1={padX}
            y1={padY}
            x2={width - padX}
            y2={padY}
            stroke="rgba(255,255,255,0.08)"
            strokeDasharray="4 4"
          />
          <line
            x1={padX}
            y1={padY + plotH / 2}
            x2={width - padX}
            y2={padY + plotH / 2}
            stroke="rgba(255,255,255,0.08)"
            strokeDasharray="4 4"
          />
          <line
            x1={padX}
            y1={padY + plotH}
            x2={width - padX}
            y2={padY + plotH}
            stroke="rgba(255,255,255,0.14)"
          />
          {/* Blue line */}
          <path
            d={buildPath('bottomCpm')}
            fill="none"
            stroke="#3B82F6"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Red line */}
          <path
            d={buildPath('topCpm')}
            fill="none"
            stroke="#F43F5E"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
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

  // Brief lockout prevents accidental rematch from frantic taps right at 0.0s
  useEffect(() => {
    const timer = window.setTimeout(() => setCanRematch(true), 850);
    return () => window.clearTimeout(timer);
  }, []);

  const winnerHeading =
    result.winner === 'top'
      ? '紅方獲勝'
      : result.winner === 'bottom'
        ? '藍方獲勝'
        : '雙方平手';

  const winnerAccent =
    result.winner === 'top'
      ? 'text-rose-400'
      : result.winner === 'bottom'
        ? 'text-blue-400'
        : 'text-amber-300';

  const reasonSummary =
    result.reason === 'ko'
      ? `推滿領地提前 KO · 用時 ${result.elapsedSec} 秒`
      : result.reason === 'draw'
        ? `${result.durationSec} 秒激戰勢均力敵`
        : `${result.durationSec} 秒時間到判定 · 領先 ${result.leadMarginPct}%`;

  const players = [
    {
      key: 'top' as const,
      name: '紅方 · 上方',
      isWinner: result.winner === 'top',
      accent: 'text-rose-400',
      borderClass:
        result.winner === 'top'
          ? 'border-rose-500/70 bg-rose-950/25'
          : 'border-white/10 bg-[#0D1017]',
      stats: result.top,
    },
    {
      key: 'bottom' as const,
      name: '藍方 · 下方',
      isWinner: result.winner === 'bottom',
      accent: 'text-blue-400',
      borderClass:
        result.winner === 'bottom'
          ? 'border-blue-500/70 bg-blue-950/25'
          : 'border-white/10 bg-[#0D1017]',
      stats: result.bottom,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="對戰結算報告"
      data-testid="results-modal"
      className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div
        className={`w-full max-w-[560px] rounded-2xl bg-[#13161E] border border-white/15 shadow-[0_28px_72px_rgba(0,0,0,0.88)] p-5 sm:p-6 flex flex-col gap-4 transition-transform duration-200 ${
          flipped ? 'rotate-180' : ''
        }`}
      >
        {/* Header: Winner & Tabletop Flip Button */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-num">
              <span>{reasonSummary}</span>
              <span aria-hidden="true">·</span>
              <span>
                戰績 {sessionScore.top}:{sessionScore.bottom}
              </span>
            </div>
            <div className="flex items-center gap-2.5 mt-1">
              <Trophy className={`w-7 h-7 shrink-0 ${winnerAccent}`} />
              <h2
                data-testid="winner-heading"
                className={`font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none ${winnerAccent}`}
              >
                {winnerHeading}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="翻轉結算畫面給對面玩家查看"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D222E] hover:bg-[#272D3D] border border-white/12 text-xs font-medium text-slate-200 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>翻轉視角</span>
          </button>
        </div>

        {/* Side-by-Side Head-to-Head Metrics */}
        <div className="grid grid-cols-2 gap-3">
          {players.map((p) => (
            <div
              key={p.key}
              data-testid={`result-${p.key}`}
              className={`rounded-xl border p-3.5 sm:p-4 flex flex-col gap-3 ${p.borderClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-sm font-bold ${p.accent}`}>{p.name}</span>
                {p.isWinner && (
                  <span className="text-xs font-bold text-amber-300 whitespace-nowrap">
                    WIN
                  </span>
                )}
              </div>

              {/* Primary KPIs: Average & Peak CPM */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
                <div>
                  <div className="text-[11px] text-slate-400">平均點擊率</div>
                  <div
                    data-testid={`result-${p.key}-avg-cpm`}
                    className="font-mono-num text-xl sm:text-2xl font-bold text-white leading-tight mt-0.5"
                  >
                    {p.stats.avgCpm}
                  </div>
                  <div className="text-[10px] text-slate-500">次/分</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">最高點擊率</div>
                  <div
                    data-testid={`result-${p.key}-peak-cpm`}
                    className="font-mono-num text-xl sm:text-2xl font-bold text-amber-300 leading-tight mt-0.5"
                  >
                    {p.stats.peakCpm}
                  </div>
                  <div className="text-[10px] text-slate-500">次/分</div>
                </div>
              </div>

              {/* Secondary Breakdown */}
              <div className="flex flex-col gap-1 pt-2 border-t border-white/10 text-xs font-mono-num text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-sans">總有效點擊</span>
                  <span className="font-bold text-white">
                    {p.stats.validTaps} 次
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-sans">最終領地</span>
                  <span className="font-bold text-white">
                    {p.stats.finalTerritoryPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-sans">未釋放攔截</span>
                  <span className="text-slate-400">
                    {p.stats.blockedTaps} 次
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Center-Positioned Action Controls (safe from top/bottom rapid tap zones) */}
        <div
          data-testid="results-actions"
          className="flex items-center gap-3 py-1"
        >
          <button
            type="button"
            data-start="true"
            disabled={!canRematch}
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayAgain();
            }}
            className={`flex-1 py-3 px-5 rounded-xl font-bold text-base inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              canRematch
                ? 'bg-white hover:bg-slate-100 active:scale-[0.99] text-[#0F1115] cursor-pointer'
                : 'bg-slate-700 text-slate-300 cursor-not-allowed'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            <span>{canRematch ? '再戰一局' : '結算完成…'}</span>
          </button>
          <button
            type="button"
            disabled={!canRematch}
            onClick={(e) => {
              e.currentTarget.blur();
              onBackToTitle();
            }}
            className={`py-3 px-4 rounded-xl border border-white/12 font-semibold text-sm transition-colors whitespace-nowrap ${
              canRematch
                ? 'bg-[#1F2430] hover:bg-[#2A3040] text-slate-200 cursor-pointer'
                : 'bg-[#171B24] text-slate-500 cursor-not-allowed'
            }`}
          >
            調整設定
          </button>
        </div>

        {/* Tempo Sparkline Graph (positioned below actions in the lower safe region) */}
        <TempoChart samples={result.tempoHistory} />
      </div>
    </div>
  );
}
