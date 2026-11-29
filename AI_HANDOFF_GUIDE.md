# 極限推力對決 · Tap Push Duel — AI Model Context & Optimization Guide

> 本文件專為後續接手的 AI 編碼模型或開發者撰寫，整理了專案架構、不可破壞的核心規則（特別是 iPad 多指與單鍵釋放邏輯）、數學公式、測試指令與建議優化方向。

---

## 1. 專案定位與執行環境

- **類型**：純前端（100% Client-Side）雙人同機對戰網頁遊戲，專為平放桌面的 **iPad 上下分屏雙人對戰** 設計。
- **零外部 API 依賴**：不使用任何 LLM / Gemini API、無後端伺服器、無資料庫、無金鑰需求。音效完全由 Web Audio API 即時合成，僅 `index.html` 載入 Google Fonts。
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
- `?duration=5`：自訂對戰秒數（範圍 `2`–`180` 秒，搭配 `?autostart=1&duration=3` 可快速測試結算流程）。

---

## 2. 檔案結構與模組職責

```text
/
├── index.html                   # iPad 觸控 viewport 設定（禁縮放）、字體載入
├── AI_HANDOFF_GUIDE.md          # 本份 AI 交接與優化指南
├── src/
│   ├── index.css                # Tailwind v4、iPad 防捲動/防長按選取規則、按鈕動畫
│   ├── App.tsx                  # 遊戲狀態機外殼、Pointer/Keyboard 事件整合、rAF 模擬迴圈
│   ├── game/
│   │   ├── types.ts             # 狀態、統計、結算型別定義
│   │   ├── engine.ts            # 【純邏輯】單鍵鎖定狀態機、推力物理、CPM 計算、KO/計時結算
│   │   ├── engine.test.ts       # 核心邏輯單元測試（修改 engine.ts 後務必通過）
│   │   └── sound.ts             # Web Audio API 程式合成音效（區分按下/釋放/攔截/倒數/勝利）
│   └── components/
│       ├── ArenaCanvas.tsx      # 獨立 Canvas2D 特效層（動態戰線、衝擊波、火花、零 GC 物件池）
│       ├── PlayerPad.tsx        # 上/下方單鍵按鈕（上方 rotate-180、實體下壓/回彈視覺）
│       ├── CenterHud.tsx        # 中央雙向數據條（雙方次/分頻率、領先百分比、優勢指標、計時器）
│       ├── TitleOverlay.tsx     # 開場設定（15/30/45/60秒、KO開關、累計勝場）
│       ├── PauseModal.tsx       # 暫停選單
│       └── ResultsModal.tsx     # 賽後結算（獲勝者、平均/最高次/分、走勢折線圖、視角翻轉）
```

---

## 3. 不可破壞的核心規格（Invariants）

後續修改或優化時，請務必維持以下 5 項核心行為：

1. **iPad 上下兩側獨立多指 + 同側嚴格單鍵鎖定（Single-Button Lock）**
   - 位置：`src/game/engine.ts` 的 `handlePointerDown` / `handlePointerUp`。
   - 每位玩家維護獨立的 `activePointers: Set<number>`（對應每個觸控手指的 `pointerId`）。
   - **規則**：當同側 `activePointers.size > 0`（尚有任一手指未離開螢幕）時，同側所有新的 `pointerdown` 皆判定為 **`blocked`（無效）**，不增加點擊數、不施加推力，並累計 `blockedTaps`；**直到該側所有手指都離開（`activePointers.size === 0`）**，按鈕才會回到 `RELEASED` 狀態，下一次按壓才有效。
   - **Pointer Capture**：`PlayerPad.tsx` 對每個 `pointerId` 呼叫 `setPointerCapture`，並監聽 `pointerup`、`pointercancel`、`lostpointercapture`，加上 `window.blur` / `visibilitychange` 清除，避免 iPad 邊緣手勢造成按鍵卡死。

2. **按下與釋放必須有明確不同的狀態與音效**
   - 視覺：`PRESSED` 時按板物理下沉（`translate-y-[8px]`）、高亮度高亮邊框與「施力下壓中」狀態提示；`RELEASED` 時立體陰影回彈並顯示「點擊推進 / 已釋放待命」；被攔截時短暫震動並顯示「單鍵鎖定：請先完全放開再按」。
   - 音效：`src/game/sound.ts` 針對上下兩方設定不同基準音高（紅方偏亮、藍方偏沉），且 `playPress`（低沉衝擊 + 機械微動音）、`playRelease`（清脆高音回彈聲）、`playBlocked`（沉悶低通阻擋音）三者明確區隔。首次觸碰即呼叫 `soundEngine.unlock()` 以符合 iOS/iPadOS Safari 音效解鎖限制。

3. **中央頻率單位與領先百分比定義**
   - 頻率一律以 **「每分鐘點擊次數（次/分 / CPM）」** 計算：
     - 即時頻率：`CPM_WINDOW_MS = 1500ms` 滑動視窗內有效點擊數換算為每分鐘次數（`computeRollingCpm`），停手 1.5 秒後自然歸零。
     - 最終平均點擊率：`Math.round((validTaps / elapsedSec) * 60)`。
     - 最高點擊率：整局記錄之即時 CPM 最大值（保底不低於平均點擊率）。
   - 領先百分比：`targetPosition ∈ [-100, +100]`，紅方領地 `50 + pos/2`、藍方領地 `50 - pos/2`，領先差值 `leadMarginPct = |topPct - bottomPct| = |pos|`，確保領地百分比與領先百分比數學完全一致。

4. **效能與節電架構**
   - `ArenaCanvas.tsx` 採用事件驅動喚醒（`requestDraw()`）與固定大小粒子物件池（`MAX_RINGS = 28`, `MAX_SPARKS = 84`），無動畫時自動休眠 0% CPU。
   - `App.tsx` 的模擬 `requestAnimationFrame` 僅在 `phase === 'playing'` 執行，並對 React HUD 更新進行節流（~80ms），避免 60Hz React 重繪造成觸控延遲。

5. **狀態同步與無障礙屬性**
   - `document.body.dataset.state` 同步反映 `'title' | 'playing' | 'paused' | 'gameover'`。
   - 主要開始／再戰按鈕帶有 `data-start="true"`，方便鍵盤快速開局與自動化測試。

---

## 4. 後續推薦優化方向（給未來模型參考）

若要進一步擴展此遊戲，可優先考慮以下高價值改進：

1. **離線 PWA 支援（Add to Home Screen）**
   - 新增 `manifest.webmanifest` 與簡易 Service Worker，將 Google Fonts 改為可離線降級（系統字體備援），讓 iPad 加入主畫面後可完全離線、全螢幕無網址列遊玩。
2. **體感進階競技模式**
   - **節奏加權 / 疲勞曲線模式**：在標題頁增加模式切換（如「標準推力」、「雙倍決戰：最後 5 秒推力 ×1.5」、「精準節拍加分」）。
   - **三戰兩勝（BO3 / BO5）錦標賽模式**：自動記錄局數並在達成勝場時播放總冠軍特效。
3. **進階賽後數據與歷史紀錄**
   - 利用 `localStorage` 本機保存歷史最高峰值 CPM 紀錄（不經網路、完全隱私）。
   - 在賽後折線圖新增「領地佔比變化曲線」切換按鈕，讓玩家回顧整場拉鋸轉折點。
4. **可自訂雙人名稱與鍵位／配色無障礙**
   - 允許輸入雙人暱稱或切換色盲友善配色組（例如橘 vs 藍）。
5. **精簡未使用的模板依賴**
   - 若部署到外部靜態空間（如 GitHub Pages），可從 `package.json` 移除模板預裝但本專案未使用的 `@google/genai`、`express`、`dotenv`、`motion`、`@types/express`，縮減 `npm install` 安裝時間。
