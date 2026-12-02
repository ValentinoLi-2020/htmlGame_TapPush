interface PauseModalProps {
  remainingSec: number;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleFullscreen: () => void;
  onBackToTitle: () => void;
}

export function PauseModal({
  remainingSec,
  fullscreenSupported,
  isFullscreen,
  onResume,
  onRestart,
  onToggleFullscreen,
  onBackToTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="對戰暫停"
      data-testid="pause-modal"
      className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[360px] rounded-2xl bg-[#14171F] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.85)] p-6 flex flex-col gap-5 text-center">
        <div>
          <h2 className="font-display text-3xl font-extrabold text-white tracking-tight">
            對戰已暫停
          </h2>
          <p className="text-sm text-slate-400 mt-1 font-mono-num">
            剩餘時間 {remainingSec.toFixed(1)} 秒
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full py-3 px-5 rounded-xl bg-white hover:bg-slate-100 text-[#0F1115] font-bold text-base transition-colors cursor-pointer whitespace-nowrap"
          >
            繼續對戰
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-full py-3 px-5 rounded-xl bg-[#1F2430] hover:bg-[#2A3040] border border-white/12 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            重新開始本局
          </button>
          {fullscreenSupported && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              className="w-full py-2.5 px-5 rounded-xl bg-[#1A1E28] hover:bg-[#242A38] border border-white/10 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {isFullscreen ? '退出全螢幕' : '切換全螢幕模式'}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onBackToTitle();
            }}
            className="w-full py-2.5 px-5 rounded-xl text-slate-400 hover:text-white font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            返回設定畫面
          </button>
        </div>
      </div>
    </div>
  );
}
