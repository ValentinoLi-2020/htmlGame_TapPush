# 熱血拔河對決（極限推力對決 · Tap Push Duel v2.5）— AI Model Context & Optimization Guide

> 本文件專為後續接手的 AI 編碼模型或開發者撰寫，整理了 v2.5 16-bit 熱血高校像素運動會版的架構、不可破壞的核心規則（特別是單鍵釋放鎖定與防誤觸安全護框）、數學公式、字體授權與測試指令。

---

## 1. 專案定位與執行環境

- **類型**：純前端（100% Client-Side）雙人同機對戰網頁遊戲，支援 **手機／平板對坐模式（上方 180° 旋轉）** 與 **桌機正向鍵盤模式**。
- **美術風格**：正統 16-bit 熱血高校（國雄君）三角眼像素風，搭配內嵌開源繁中像素字體 **Cubic 11（俐方體 11 號，OFL-1.1 授權）**，所有角色與場景皆由程式繪製於低解析度整數緩衝畫布後進行 nearest-neighbour 放大。
- **零外部 API 依賴**：不使用任何 LLM API、無後端伺服器、無資料庫。音效完全由 Web Audio API 即時合成（發令槍聲、拔河施力、換把釋放、鎖定阻擋、落泥濺水、三連哨與觀眾歡呼）。
- **技術棧**：React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Canvas2D + Web Audio API + `node:test`（透過 `tsx` 執行單元測試）。

### 快速啟動與測試指令
```bash
npm install
npm run dev                         # 啟動本機開發伺服器 (port 3000)
npm run build                       # 建置純靜態檔案至 dist/（可部署至 GitHub Pages / Cloudflare Pages）
npm run lint                        # TypeScript 型別檢查 (tsc --noEmit)
npx tsx --test src/game/engine.test.ts  # 執行核心邏輯單元測試
```

### 測試用 URL 參數
- `?autostart=1`：跳過標題畫面直接開局（方便自動化測試）。
- `?duration=5`：自訂對戰秒數（範圍 `2`–`180` 秒，搭配 `?autostart=1&duration=3` 可快速測試終場演出與結算流程）。

---

## 2. 檔案結構與模組職責

```text
/
├── index.html                   # 觸控 viewport 設定（禁縮放）、v2.5 metadata
├── AI_HANDOFF_GUIDE.md          # 本份 AI 交接與優化指南
├── src/
│   ├── assets/fonts/
│   │   ├── Cubic_11.woff2       # 俐方體 11 號繁中像素字體（本地打包，離線可用）
│   │   └── Cubic_11-LICENSE.txt # SIL Open Font License 1.1
│   ├── index.css                # Tailwind v4、Cubic11 @font-face、防誤觸護框 (.edge-guard-*)、像素卡片按鈕樣式
│   ├── App.tsx                  # 上／中／下版面狀態機、Pointer/Keyboard 整合、faceToFace 偏好、1.6s 終場延遲
│   ├── game/
│   │   ├── types.ts             # 狀態、統計、結算型別定義
│   │   ├── engine.ts            # 【純邏輯】單鍵鎖定狀態機、推力物理、CPM 計算、KO/計時結算
│   │   ├── engine.test.ts       # 核心邏輯單元測試（修改 engine.ts 後務必通過）
│   │   ├── pixelArt.ts          # 16-bit 像素繪圖套件（6 種顏文字表情、2 頭身選手、裁判、啦啦隊、對話框）
│   │   └── sound.ts             # Web Audio API 程式合成音效（發令槍、按下/釋放/攔截、泥坑濺水、三連哨與歡呼）
│   └── components/
│       ├── StageCanvas.tsx      # 橫向 16-bit 像素主舞台（2v2 選手、裁判鳴槍/宣判、啦啦隊、泥坑終場演出、能量光球）
│       ├── ArenaCanvas.tsx      # 透明像素特效覆蓋層（方形衝擊波、像素火花、最後 10 秒警戒框）
│       ├── PlayerPad.tsx        # 上／下方像素按板（內縮安全間距、即時表情像素頭像、隊伍方向箭頭、CPM/領先數據）
│       ├── CenterHud.tsx        # 緊湊像素計分條（位於主舞台正上方，零遮擋裁判與氣泡框）
│       ├── TitleOverlay.tsx     # v2.5 標題設定頁（時間、對坐雙人模式、泥坑 KO、小朋友顏文字玩法卡）
│       ├── PauseModal.tsx       # 像素暫停選單
│       └── ResultsModal.tsx     # 賽後結算（獲勝/落敗顏文字與像素頭像、平均/最高手速、折線圖、視角翻轉）
```

---

## 3. 不可破壞的核心規格（Invariants）

後續修改或優化時，請務必維持以下核心行為：

1. **上下兩側獨立多指 + 同側嚴格單鍵鎖定（Single-Button Lock）**
   - 位置：`src/game/engine.ts` 的 `handlePointerDown` / `handlePointerUp`。
   - 每位玩家維護獨立的 `activePointers: Set<number>`（對應每個觸控手指的 `pointerId`）。
   - **規則**：當同側 `activePointers.size > 0`（尚有任一手指未離開螢幕）時，同側所有新的 `pointerdown` 皆判定為 **`blocked`（無效）**，不增加點擊數、不施加推力，並累計 `blockedTaps`；**直到該側所有手指都離開（`activePointers.size === 0`）**，按鈕才會回到 `RELEASED` 狀態，下一次按壓才有效。
   - **Pointer Capture**：`PlayerPad.tsx` 對每個 `pointerId` 呼叫 `setPointerCapture`，並監聽 `pointerup`、`pointercancel`、`lostpointercapture`，加上 `window.blur` / `visibilitychange` 清除，避免邊緣手勢造成按鍵卡死。

2. **上／中／下防誤觸安全護框（Kid Edge Guard）**
   - 頂部與底部設置不可點擊的像素安全護框（`.edge-guard-top` / `.edge-guard-bottom`）：桌機約 20px，觸控裝置（`pointer: coarse`）至少 46px 並自動疊加 `env(safe-area-inset-top/bottom)`，保護小朋友遊玩時不拉出通知列、Home 列或返回手勢。
   - 上方（紅隊）對應主舞台左側、下方（藍隊）對應主舞台右側；對坐模式（`faceToFace`，預設觸控開啟、桌機關閉，存於 `localStorage` 的 `tap-push-face-to-face`）會旋轉上方按板 180° 並自動反轉方向箭頭（`▶` 指向螢幕左方紅隊）。

3. **按下與釋放必須有明確不同的狀態、動畫與音效**
   - 視覺與動畫：`PRESSED` 時按板物理下沉、角色後仰猛拉 `( ◣皿◢ )` / `( ＞皿＜ )` 並從按板射出能量光球到己方隊伍；`RELEASED` 超過 ~80ms 慣性後角色站起換把 `( ｀・ω・´ )`；高速連拍（CPM ≥ 150 且 400ms 內有按壓）保持拉扯壓縮節奏不殘影；未放開連按顯示 `( °_°; )!` 與發抖驚嘆號；落後超過 -18 顯示打滑與 `( T Д T )` / `( △ Д △ )`；結束時播放 1.6 秒終場演出（裁判吹哨、輸家滑進泥坑 `(@Д@)`/`(×_×)`、贏家與啦啦隊跳躍 `( ≧▽≦ )`）後才顯示 `ResultsModal`。
   - 音效：`src/game/sound.ts` 區分發令槍（`playStartGun`）、按下（`playPress`）、釋放（`playRelease`）、鎖定（`playBlocked`）、落泥（`playMudSplash`）與三連哨歡呼（`playVictory`）。首次觸碰即呼叫 `soundEngine.unlock()` 以符合 iOS/iPadOS Safari 限制。

4. **中央頻率單位與領先百分比定義**
   - 頻率一律以 **「每分鐘點擊次數（次/分 / CPM）」** 計算：
     - 即時頻率：`CPM_WINDOW_MS = 1500ms` 滑動視窗內有效點擊數換算為每分鐘次數（`computeRollingCpm`），停手 1.5 秒後自然歸零。
     - 最終平均點擊率：`Math.round((validTaps / elapsedSec) * 60)`。
     - 最高點擊率：整局記錄之即時 CPM 最大值（保底不低於平均點擊率）。
   - 領先百分比：`targetPosition ∈ [-100, +100]`，紅方領地 `50 + pos/2`、藍方領地 `50 - pos/2`，領先差值 `leadMarginPct = |topPct - bottomPct| = |pos|`。

5. **狀態同步與測試用屬性**
   - `document.body.dataset.state` 同步反映 `'title' | 'countdown' | 'playing' | 'paused' | 'gameover'`。
   - 主要開始／再戰按鈕帶有 `data-start="true"`，並保留所有既有 `data-testid`（`pad-top`、`pad-bottom`、`top-cpm`、`bottom-cpm`、`top-lead`、`bottom-lead`、`match-timer`、`advantage-pointer`、`center-hud`、`title-overlay`、`results-modal`、`winner-heading`、`result-top`、`result-bottom`、`results-actions`、`pause-modal`、`app-version`、`arena-canvas`）。

---

## 4. 後續推薦優化方向

1. **離線 PWA Service Worker**：讓平板「加入主畫面」後 100% 離線遊玩（`Cubic_11.woff2` 已本地打包，不需依賴外部字體 CDN）。
2. **三戰兩勝（BO3 / BO5）運動會錦標賽模式**：頒發金盃像素演出與連勝記錄。
3. **自訂隊名與色盲友善配色組**：允許選擇橘 vs 藍等高對比隊服。
