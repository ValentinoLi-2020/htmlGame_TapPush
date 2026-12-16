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
      className="fixed inset-0 z-40 bg-[#16121e]/76 flex items-center justify-center p-4"
    >
      <div className="pixel-card w-full max-w-[360px] bg-[#fff5e4] text-[#16121e] p-5 flex flex-col gap-4 text-center">
        <div className="pb-2 border-b-[3px] border-[#16121e]">
          <h2 className="font-pixel text-2xl sm:text-3xl font-bold text-[#16121e]">
            比賽暫停中
          </h2>
          <p className="text-sm text-[#594b6e] mt-1 font-mono-num">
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
            className="pixel-btn w-full py-2.5 px-5 bg-[#ffd23f] hover:bg-[#ffe14d] text-[#16121e] font-bold text-base cursor-pointer whitespace-nowrap"
          >
            繼續比賽！
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="pixel-btn w-full py-2.5 px-5 bg-[#e6dcc8] hover:bg-[#f0e6d2] text-[#16121e] font-bold text-sm cursor-pointer whitespace-nowrap"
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
              className="pixel-btn w-full py-2 px-5 bg-[#e6dcc8] hover:bg-[#f0e6d2] text-[#3a304d] font-bold text-sm cursor-pointer whitespace-nowrap"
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
            className="pixel-btn w-full py-2 px-5 bg-[#d4c8b4] hover:bg-[#e6dcc8] text-[#4b3f5e] font-bold text-sm cursor-pointer whitespace-nowrap"
          >
            返回主畫面
          </button>
        </div>
      </div>
    </div>
  );
}
