/**
 * 牛熊階梯策略監控的 API 型別，鏡射後端三支端點（欄位名稱即 wire key，請勿更名）：
 *   - GET /api/get_strategy_definition       → StrategyDefinition（策略虛擬碼、參數、名詞，由目前設定產生）
 *   - GET /api/get_strategy_monitor[?date=]   → StrategyMonitor（某個決策日的逐檔決策快照，schema_version 2）
 *   - GET /api/get_strategy_monitor_history   → StrategyMonitorHistory（決策日清單與回放進度）
 *
 * 百分比、價格與說明文字都由後端格式化成字串；前端只負責排版，不重算任何交易訊號。
 */

/** 虛擬碼的一行：depth 為縮排層級，id 非空代表這行是可評估的規則（沒有 id 的行是動作或標題文字）。 */
export interface StrategyLine {
  depth: number;
  id: string;
  text: string;
}

/** 參數表的一列：values 與 StrategyDefinition.stocks 依序對齊。 */
export interface StrategyParam {
  id: string;
  label: string;
  values: string[];
  note?: string;
}

/** 兩檔共用的設定項目（標籤 + 已格式化的數值）。 */
export interface StrategyShared {
  label: string;
  value: string;
}

/** 名詞解釋的一項。 */
export interface StrategyGlossaryEntry {
  term: string;
  meaning: string;
}

/** GET /api/get_strategy_definition 的回應。 */
export interface StrategyDefinition {
  strategy_version: string;
  name: string;
  intro: string[];
  lines: StrategyLine[];
  stocks: string[];
  params: StrategyParam[];
  shared: StrategyShared[];
  glossary: StrategyGlossaryEntry[];
}

/** 虛擬碼單行對某檔股票的評估結果：yes 成立、no 不成立、skip 略過（沒走到的行不會出現在 path）。 */
export type StepStatus = "yes" | "no" | "skip";

/** 一檔股票當天走過的虛擬碼路徑項目。 */
export interface StrategyStep {
  line: string;
  status: StepStatus;
  detail: string;
}

/** 當天實際成交的委託；rule 是觸發它的虛擬碼行 id，tag 是回測標籤，tier 是試單階數（非試單為 0）。 */
export interface StrategyOrder {
  side: "buy" | "sell";
  rule: string;
  tag: string;
  tier: number;
  shares: number;
  price: number;
  amount: number;
}

/** 決策後該檔的一個即時狀態值（以 id 跨股票對齊）。 */
export interface StrategyStateItem {
  id: string;
  label: string;
  value: string;
  note: string;
}

/**
 * 一個會改變下一次決策的關鍵價位（近一年最高、牛熊均線、一般買進上限、停利線、各階試單）；
 * note 說明開盤或收盤到了這裡會發生什麼事。清單由高到低排序，沒有可用資料時為空。
 */
export interface StrategyLevel {
  id: string;
  label: string;
  price: number;
  note: string;
}

/** 單一股票在某決策日的結果；headline 是成交規則的說明或「不動作：第一個決定性原因」，不含市況前綴。 */
export interface StrategyMonitorStock {
  stock_id: string;
  status: "evaluated" | "unavailable";
  decision_price: number | null;
  bull: boolean;
  headline: string;
  order: StrategyOrder | null;
  path: StrategyStep[];
  state: StrategyStateItem[];
  /** 決策後的關鍵價位；舊版後端沒有這個欄位。 */
  levels?: StrategyLevel[];
}

/** 決策日的帳戶總覽（開盤資產、現金前後、決策後持股市值）。 */
export interface StrategyAccount {
  cash_before: number;
  equity: number;
  cash_after: number;
  holding_value_after: number;
}

/** GET /api/get_strategy_monitor 的回應（schema_version 2）。 */
export interface StrategyMonitor {
  schema_version: number;
  strategy_version: string;
  decision_date: string;
  indicator_date: string;
  recorded_at: string;
  execution_mode: "live" | "catchup";
  decision_price_basis: string;
  account: StrategyAccount;
  stocks: StrategyMonitorStock[];
}

/** 決策日清單中的一筆成交動作（哪一檔、買或賣、由哪條規則觸發）。 */
export interface StrategyHistoryAction {
  stock_id: string;
  side: "buy" | "sell";
  rule: string;
}

/** 決策日清單的一筆：summary 只用來顯示；是否不動作看 idle，成交內容看 actions。 */
export interface StrategyHistoryEntry {
  decision_date: string;
  execution_mode: "live" | "catchup";
  recorded_at: string;
  summary: string;
  idle: boolean;
  actions: StrategyHistoryAction[];
}

/** GET /api/get_strategy_monitor_history[?limit=N] 的回應；entries 由新到舊，帶 limit 時只有最新 N 筆，total 為全部筆數。 */
export interface StrategyMonitorHistory {
  entries: StrategyHistoryEntry[];
  total: number;
  oldest_date: string;
  newest_date: string;
  last_processed_date: string;
  latest_market_date: string;
}
