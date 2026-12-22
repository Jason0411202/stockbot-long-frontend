# stockbot-long-frontend

[stockbot-long-backend](https://github.com/Jason0411202/stockbot-long-backend) 的前端：以 Next.js App Router + TypeScript 打造，把台股 ETF 長線／波段策略（牛熊階梯策略）的模擬帳本攤開來看——今天買賣了什麼、為什麼、現在持有什麼、再漲跌多少會發生什麼事，以及和買進持有相比的長期績效。

資料於 **runtime** 由瀏覽器直接向後端 REST API 抓取（後端 CORS 為 `*`），因此 build 不再依賴後端可連線。

## 技術棧

| 範疇 | 選用 |
| --- | --- |
| 框架 | Next.js 15（App Router） |
| 語言 | TypeScript（strict） |
| 資料抓取 | [SWR](https://swr.vercel.app/)（client-side、stale-while-revalidate） |
| 圖表 | 自製 SVG 元件（[`src/components/charts/`](src/components/charts/)，不依賴圖表套件；滑鼠、觸控與鍵盤都能逐日讀值） |
| 樣式 | CSS Modules + design tokens（CSS 變數，無 UI 框架；淺色與深色各自配色） |
| 測試 | Vitest（單元）、Playwright（E2E） |
| 部署 | Vercel |

## 環境變數

只有一個必要變數：後端 API 的**完整 origin（含協定）**。

```bash
# 本機開發（後端以 go run 起在 :8080，HTTP）
NEXT_PUBLIC_BACKEND_URL=http://localhost:8080

# 正式環境（Vercel）：請用 HTTPS 網域（後端由 Caddy 提供 TLS），
# 避免瀏覽器 mixed-content 阻擋
NEXT_PUBLIC_BACKEND_URL=https://your-backend-domain.com
```

- 倉庫已附 `.env`（本機預設指向 `http://localhost:8080`）與 `.env.example`（含說明）。
- 需覆寫本機值時，建立 `.env.local`（已被 gitignore）。
- 部署到 Vercel 時，於專案的 **Environment Variables** 設定 `NEXT_PUBLIC_BACKEND_URL`。

## 本機開發

```bash
# 1) 先啟動後端（另一個 repo），預設監聽 :8080
#    見 stockbot-long-backend/docs/development.md（go run，需 DB）

# 2) 安裝相依並啟動前端
npm install
npm run dev
# 開啟 http://localhost:3000
```

> 後端未啟動時，各頁會優雅顯示錯誤狀態（而非崩潰或 build 失敗）。

### 沒有後端時預覽（mock 後端）

`scripts/mock-backend.mjs` 以 e2e 的假資料提供各頁所需的全部 API：[`strategy-fixture.ts`](e2e/strategy-fixture.ts) 是兩檔股票、30 個決策日的策略監控（含停利出場與試單），[`portfolio-fixture.ts`](e2e/portfolio-fixture.ts) 是同一個帳戶的持股、賣出紀錄、七年多的股價與績效。

```bash
npm run mock:backend                                       # 啟動 mock 後端 http://localhost:8787
NEXT_PUBLIC_BACKEND_URL=http://localhost:8787 npm run dev  # 另一個終端機，前端指向 mock
```

`MOCK_STATE=unavailable` 讓策略監控回 503（尚無決策），`MOCK_STATE=replay` 模擬系統回放中（只處理到 2026-10-30），`MOCK_STATE=long` 讓決策日清單有 1,800 筆（完整跑過歷史後的規模）。需要 Node 22.6 以上（`--experimental-strip-types`；Node 24 預設即支援）。

## 頁面與路由

| 路由 | 內容 |
| --- | --- |
| `/` | 總覽：一句話說現況、總資產與當日變動、資金配置、資產走勢、最近的決策與關鍵價位、和買進持有的對照、最近的買賣 |
| `/strategy_monitor` | 策略監控：每個決策日「做了什麼、為什麼」、逐條規則的判斷、目前狀態與參數（見下） |
| `/unrealized_gains_losses` | 未實現損益：離停利線多遠、持股合計，以及每一批買進的現況與原因 |
| `/realized_gains_losses` | 已實現損益：賺賠次數與平均、每次賣出的柱狀圖，點柱子或展開列可看當時賣掉的批次 |
| `/stock_statistic_data` | 追蹤標的：每檔的價格、近一年走勢與位置、上次更便宜或更貴的時間、持有狀況 |
| `/stocks/[stockId]` | 個股：收盤價與買賣點（疊上牛熊均線與停利線）、關鍵價位、買賣紀錄 |
| `/performance` | 策略績效：和買進持有的對照、逐年報酬，以及可自選指標、共用游標的走勢圖 |

### 介面原則

- **先說結論**：每一頁開頭用一兩句由資料產生的話說明現況（[`narrative.ts`](src/lib/narrative.ts)），再往下看數字與細節。
- **關鍵價位**：像五檔報價一樣由高到低排列，現價夾在中間，直接寫出再漲或再跌多少會發生什麼事（[`PriceLadder.tsx`](src/components/strategy/PriceLadder.tsx)）。
- **顏色只有固定的意思**：紅是賺錢、買進、多頭，綠是賠錢、賣出、空頭（台股慣例）；藍是策略，灰是買進持有；琥珀是警告與錯誤，不和漲跌混用。
- **金額倍率**：頁首可以把資產、成本、損益換算成自己的資金規模；股價、股數、百分比與本金倍數不變。設定記在 cookie。

## 與後端對接

API client 集中在 [`src/lib/api/`](src/lib/api/)；型別 [`types.ts`](src/lib/api/types.ts) 與 [`strategy-types.ts`](src/lib/api/strategy-types.ts) 鏡射後端 `internal/dto/*.go`。

| 函式（[endpoints.ts](src/lib/api/endpoints.ts)） | 後端路徑 |
| --- | --- |
| `getUnrealizedGainsLosses()` | `GET /api/get_unrealized_gains_losses` |
| `getRealizedGainsLosses()` | `GET /api/get_realized_gains_losses` |
| `getStockStatistics()` | `GET /api/get_stock_statistic_data` |
| `getStockHistory(stockId)` | `GET /api/get_stock_history_data?stockId=…` |
| `getPerformanceSummary()` | `GET /api/get_performance_summary` |
| `getPerformanceHistory({ from? })` | `GET /api/get_performance_history[?from=YYYY-MM-DD]`（全期取樣；帶 `from` 只取那天之後，一年左右就是逐日資料） |
| `getStrategyDefinition()` | `GET /api/get_strategy_definition`（策略虛擬碼、參數表、共用設定、名詞；隨後端設定產生） |
| `getStrategyMonitor(date?)` | `GET /api/get_strategy_monitor?date=YYYY-MM-DD`（省略日期為最新決策；`schema_version` 2） |
| `getStrategyMonitorHistory({ limit? })` | `GET /api/get_strategy_monitor_history[?limit=N]`（決策日清單由新到舊，每筆帶 `summary`、`idle`、`actions`；`total` 為全部筆數；帶 `limit` 只回最新 N 筆；另有已處理到哪天、行情到哪天） |

> 後端詳見 <https://github.com/Jason0411202/stockbot-long-backend>（`docs/api.md`）。

### 策略監控

`/strategy_monitor` 一頁看完「當天決定了什麼與為什麼、策略怎麼運作、參數是多少、系統跑到哪裡」：

1. **頁首**：決策日期（預設最新；前一天／後一天、下拉選歷史日期、回到最新），與處理進度——「已處理到 X」，系統還在回放歷史時為「回放中：已處理到 X（行情到 Y）」。
2. **今天做了什麼**：帳戶總覽（開盤資產、現金決策前→後、決策後持股市值），以及每檔的多空、後端組好的一句話結論、成交委託與關鍵價位。
3. **最近的決策**：最近 30 個決策日各一行摘要，預設收起後端標示 `idle`（全部不動作）的日子，點一列切到該日；由歷史行情回放補算的日子，只在那一段的開頭說明一次；有買賣的日子只列成交的那幾檔，買賣章依 `actions`，`summary` 只當顯示文字。
4. **交易策略（虛擬碼）**：左邊依縮排列出規則，右邊每檔一欄，寫出 ✓ 成立／✗ 不成立／— 略過與依據，從上往下看一欄就是那一檔當天的決策過程；觸發委託的規則上色，沒有任何股票走到的規則變淡；可只看單一檔。
5. **目前狀態**與**參數設定**：每檔一欄的對照表，同一項目跨股票對齊；各檔共用的設定另外列出。
6. **名詞解釋**：預設收合。

行為與資料原則：

- 三支端點各自載入，任何一支失敗都不影響其他區塊；載入中顯示骨架。
- 尚無任何決策（503 `strategy_monitor_unavailable`）時，仍顯示虛擬碼與參數，並說明「系統正在回放歷史」；指定日期沒有紀錄（404）可一鍵回到最新；`schema_version` 不是 2 時顯示版本不相容訊息。
- 最新決策每 60 秒更新；選定過去日期後只讀一次，不會被背景更新切回最新。
- 決策日清單分兩個請求，避免上千筆的清單被一直輪詢：輪詢只取最近 30 筆（`?limit=30`，含處理進度與 `total`；回放中每 10 秒，完成後每 60 秒），完整清單（日期下拉依月份分組、前一天／後一天）只在載入、回到分頁，以及輪詢回報決策日數量或最新日改變時才重抓。完整清單讀取失敗時，下拉先用最近一段並提供重試。
- 錯誤狀態用警示色（琥珀），不用台股漲跌的紅綠；後端錯誤依狀態碼加 `error` 代碼辨識（503 `strategy_monitor_unavailable`、404 `strategy_history_not_found`），代碼不符一律當一般錯誤。
- 頁面唯讀。價格、百分比與說明文字都由後端格式化，前端只負責排版，不重算交易訊號；全域金額倍率只套用在帳戶金額與委託金額，股價、股數、百分比維持原值。

## 測試與檢查

```bash
npm run typecheck     # tsc --noEmit（含 e2e 與 mock 資料）
npm run lint          # next lint
npm run test          # Vitest 單元測試（lib 純邏輯與 fixture 契約檢查）
npm run test:e2e      # Playwright E2E
npm run build         # 正式 build（不需後端在線）
```

- 單元測試聚焦純邏輯：持股與出場的彙總、開頭那句話、關鍵價位、圖表座標與刻度、格式化、API client 錯誤處理，以及策略監控的虛擬碼標記與淡化判斷、日期前後切換、處理進度標籤、快照狀態判斷；另有兩支檢查假資料前後一致並遵守後端契約（各頁數字對得上、路徑規則都在定義內等）。
- E2E 的假後端在 [`e2e/mock-backend.ts`](e2e/mock-backend.ts)，和 `npm run mock:backend` 共用，不需要真的後端：
  - `e2e/pages.spec.ts`：策略監控以外的各頁——數字對得上、圖表的游標與時間範圍、柱狀圖與表格連動、自選指標與金額倍率會記住、深淺色、手機無溢位（含觸控），以及每一頁讀取失敗後能恢復。
  - `e2e/strategy-monitor.spec.ts`：策略監控的各區塊、關鍵價位、標記與淡化、股票篩選、日期切換、回放中、503／404／版本不相容／讀取失敗、金額倍率與手機版。設定環境變數 `STRATEGY_SHOTS_DIR` 可把桌機、手機、503 狀態與後端真實輸出（`desktop-real.png`）的全頁截圖另存成 PNG。
- **後端契約核對**：[`e2e/backend-contract/`](e2e/backend-contract/) 放後端依真實行情、由實際 formatter 產生的三個 JSON（策略定義、決策快照 v2、決策日清單），從後端的 `internal/dto/testdata/` 原封複製。`src/lib/backend-contract.test.ts` 以 [`strategy-guards.ts`](src/lib/api/strategy-guards.ts) 逐欄核對型別（嚴格：欄位不多也不少）、做跨欄位一致性檢查，並確認「文字裡不放金額」（金額倍率無法縮放文字）；`e2e/backend-contract.spec.ts` 以這三個原檔回應，確認頁面能完整渲染、沒有不相容或錯誤狀態。後端改版或重新產生 fixture 後，把三個檔案重新複製進來再跑這兩支測試，它們會指出前端要跟著改的地方。
- `e2e/smoke.spec.ts` 不攔截 API，用真實後端的資料開每一頁，檢查內容有載入、沒有 JS 例外；需要後端可連線（也可用上面的 mock 後端）。設定 `PLAYWRIGHT_BASE_URL` 可以改測已部署的網址：`PLAYWRIGHT_BASE_URL=https://stockbot-long-frontend.vercel.app npx playwright test smoke`。
- 首次跑 E2E 前需安裝瀏覽器：`npx playwright install chromium`。

## 部署到 Vercel

1. 於 Vercel 匯入此 repo（框架會自動辨識為 Next.js）。
2. 設定環境變數 `NEXT_PUBLIC_BACKEND_URL` 為你的後端 **HTTPS** 網域。
3. Deploy。

## 專案結構

```
src/
├─ app/                 # App Router 頁面（各路由一個 page.tsx）
├─ components/          # shell（頁首、分頁、主題）、ui（帳頁、數字、表格、狀態）、charts，其餘依頁面分組
├─ contexts/            # 金額倍率
├─ hooks/               # SWR 資料抓取 hooks
├─ lib/                 # 純邏輯：api/（client、型別、端點）、chart/（座標與路徑）、格式化、彙總、文案、策略監控
├─ fonts/               # 數字與拉丁字用的 Archivo 子集（SIL OFL 授權，見 OFL.txt）
└─ styles/              # design tokens
e2e/                    # Playwright 測試、假後端與後端契約 fixture（backend-contract/）
scripts/                # 本機 mock 後端
```

## 免責聲明

本系統內容與回測結果僅供工程與研究參考，不構成投資建議；歷史績效不代表未來績效。
