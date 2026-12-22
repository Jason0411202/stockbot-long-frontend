/**
 * 前端 API 型別，鏡射後端 DTO（請與後端保持同步）：
 *   - internal/dto/portfolio.go    → UnrealizedGainLoss / RealizedGainLoss
 *   - internal/dto/market.go       → StockStatistic / StockHistoryPoint
 *   - internal/dto/performance.go  → PerformanceSummary（含全期回測對照）
 *
 * 後端以 snake_case 輸出 JSON，唯一例外是 `todayClosePrice`（camelCase，須保持原樣）。
 * 回測比率欄位以 JSONFloat 承載：邊界情況（NaN/±Inf、樣本不足）會序列化為 null，
 * 故對應 TS 型別為 `number | null`。
 */

/** GET /api/get_unrealized_gains_losses 的單筆回應。 */
export interface UnrealizedGainLoss {
  price_date?: string;
  price_basis?: "close" | "opening_fill";
  /** 交易日期 (YYYY-MM-DD) */
  transaction_date: string;
  stock_id: string;
  stock_name: string;
  /** 買入成交價 */
  transaction_price: number;
  /** 買入總成本 (= 成交價 × 股數) */
  investment_cost: number;
  /** 持有股數 */
  shares: number;
  /** 最近可用估值價；查詢失敗時為 0（唯一 camelCase 欄位） */
  todayClosePrice: number;
  /** 持股現值 (= 今收 × 股數) */
  now_value: number;
  /** 未實現損益 (= 現值 - 成本) */
  predict_profit_loss: number;
  /** 未實現損益率 (%) */
  predict_profit_rate: number;
}

/** GET /api/get_realized_gains_losses 的單筆回應。 */
export interface RealizedGainLoss {
  buy_date: string;
  sell_date: string;
  stock_id: string;
  stock_name: string;
  purchase_price: number;
  sell_price: number;
  investment_cost: number;
  /** 賣出總收入 */
  revenue: number;
  /** 已實現損益 (= 收入 - 成本) */
  profit_loss: number;
  /** 已實現損益率 (%) */
  profit_rate: number;
  /** 賣出股數 */
  shares: number;
}

/** GET /api/get_stock_statistic_data 的單筆回應。 */
export interface StockStatistic {
  stock_id: string;
  stock_name: string;
  /** 今日收盤價 */
  today_price: number;
  /** 距上一個低點的交易日數 (computed) */
  lower_point_days: number;
  /** 距上一個高點的交易日數 (computed) */
  upper_point_days: number;
}

/** GET /api/get_stock_history_data 的單筆回應（收盤價序列，供畫圖）。 */
export interface StockHistoryPoint {
  /** 交易日期 (YYYY-MM-DD) */
  date: string;
  /** 該日收盤價 */
  price: number;
}

/**
 * GET /api/get_performance_summary 的回應：一次回傳「本金明細 + 模擬帳本現況 + 回測指標」。
 * 本金（investing principal）指從外部注入股市的資金（期初一次性 + 每月定額），不含滾出的獲利。
 */
export interface PerformanceSummary {
  valuation_date?: string;
  valuation_basis?: string;
  strategy_version?: string;
  trading_mode?: string;
  // ── 本金明細（外部注入，非滾出的獲利） ──
  /** 期初一次性投入本金 */
  initial_cash: number;
  /** 每月定額注資設定（0 = 關閉） */
  monthly_contribution: number;
  /** 累計已注資（不含期初） */
  total_contributed: number;
  /** 投入本金合計 = 期初 + 累計注資 */
  total_invested: number;

  // ── 模擬帳本現況（每 60 秒更新 · 僅模擬記帳） ──
  /** 目前閒置現金（未投入股市的預備現金） */
  current_cash: number;
  /** 目前持股市值（最近可用估值價估） */
  holding_value: number;
  /** 總權益 = 現金 + 持股市值 */
  total_equity: number;
  /** 持股佔總資產比例 (%) = 持股市值 / 總權益；總權益 ≤ 0 時為 0 */
  holding_ratio: number;
  /** 預備現金佔總資產比例 (%) = 現金 / 總權益；與 holding_ratio 合計約 100 */
  cash_ratio: number;
  /** 累計已實現損益 */
  realized_pnl: number;
  /** 目前未實現損益 */
  unrealized_pnl: number;
  /** 總損益 = 總權益 − 投入本金 */
  total_pnl: number;
  /** 總報酬率 (%) = 總損益 / 投入本金 */
  total_return_rate: number;
  /** 和前一個交易日收盤相比的資產變動；資料不足時為 null，舊版後端沒有這個欄位 */
  day_change?: DayChange | null;

  // ── 回測績效（資料不足或評估失敗時為 null） ──
  backtest: BacktestPerformance | null;
}

/** 總資產在一個交易日內的變動。 */
export interface DayChange {
  /** 估值日 (YYYY-MM-DD) */
  date: string;
  /** 比較基準日：前一個交易日 */
  from_date: string;
  /** 變動金額 */
  amount: number;
  /** 變動率 (%) */
  rate: number | null;
}

/** 某一個日曆年的報酬率（小數）；頭尾兩年可能不滿一年。 */
export interface AnnualReturn {
  year: number;
  strategy: number | null;
  buy_hold: number | null;
}

/** 以 config 期初一次性本金跑全期回測（策略 vs 買進持有）的績效輸出。 */
export interface BacktestPerformance {
  /** 回測起點 (YYYY-MM-DD；所有追蹤股票都已發行的最早日) */
  span_start: string;
  /** 回測終點 (YYYY-MM-DD) */
  span_end: string;
  /** 回測年數 (Actual/365) */
  years: number;
  /** 回測投入本金合計（期初一次性本金） */
  total_in: number;

  /** 本策略全期績效 */
  strategy: ArmMetrics;
  /** Buy & Hold 對照組（期初一次買滿） */
  buy_hold: ArmMetrics;

  /** 買入次數 */
  buys: number;
  /** 賣出次數（含停利出場與翻空減碼） */
  sells: number;
  /** 停利出場次數 */
  trail_sells: number;
  /** 策略期末閒置現金（現金尾巴） */
  final_cash: number;
  /** 逐年報酬（由舊到新）；舊版後端沒有這個欄位 */
  annual_returns?: AnnualReturn[];
}

/** 一條權益曲線（策略 / B&H）在全期回測下的核心績效指標。比率欄位邊界可能為 null。 */
export interface ArmMetrics {
  /** 期末總權益 */
  final_equity: number;
  /** 本金倍數 = 期末權益 / 投入本金 */
  multiple: number | null;
  /** 資金加權年化報酬 (XIRR) */
  mwr: number | null;
  /** NAV 單位淨值最大回撤 (<=0，扣除注資灌水) */
  max_drawdown: number | null;
  /** Calmar = MWR / |MaxDrawdown| */
  calmar: number | null;
  /** 平均持股佔比（資金利用率） */
  avg_exposure: number | null;
}

/**
 * GET /api/get_performance_history 的單筆回應：某交易日的「統一績效快照」。
 * 同一條時間軸同時承載回測（模擬，全期皆有值）與模擬帳本（真實，go-live 後才有，之前為 null）。
 * 因回測每日依最新資料重跑、與模擬帳本共享右端（今天），故不拆成兩支端點。
 *
 * 契約見 docs/backend-request-performance-history.md。
 * 比率／倍數／報酬率欄位邊界可能為 null（對應後端 JSONFloat 的 NaN/±Inf）。
 * 模擬帳本欄位（cash…max_drawdown）在 go-live 之前為 null。
 */
export interface PerformanceHistoryPoint {
  /** 交易日 (YYYY-MM-DD)，升冪 */
  date: string;
  /** 投入本金到當日（lump-sum 為常數 = 期初本金；含注資則逐日累計） */
  invested: number;

  // ── 回測（模擬；全期皆有值） ──
  /** 策略當日權益 */
  strat_equity: number;
  /** 買進持有當日權益 */
  bh_equity: number;
  /** 策略本金倍數 = 權益 / 投入本金 */
  strat_multiple: number | null;
  /** 買進持有本金倍數 */
  bh_multiple: number | null;
  /** 策略累積報酬率 (%) */
  strat_return_rate: number | null;
  /** 買進持有累積報酬率 (%) */
  bh_return_rate: number | null;
  /** 策略當日距歷史高點回撤 (%；≤ 0) */
  strat_drawdown: number | null;
  /** 買進持有當日距歷史高點回撤 (%) */
  bh_drawdown: number | null;
  /** 策略到當日年化報酬 (%) */
  strat_cagr: number | null;

  // ── 模擬帳本（歷史帳本；go-live 前各欄為 null） ──
  /** 預備現金 */
  cash: number | null;
  /** 持股市值 */
  holding_value: number | null;
  /** 模擬帳本總權益 */
  total_equity: number | null;
  /** 持股佔比 (%) */
  holding_ratio: number | null;
  /** 現金佔比 (%) */
  cash_ratio: number | null;
  /** 總損益 = 模擬帳本總權益 − 投入本金 */
  total_pnl: number | null;
  /** 模擬帳本累積報酬率 (%) */
  total_return_rate: number | null;
  /** 模擬帳本本金倍數 */
  multiple: number | null;
  /** 累計已實現損益（到當日） */
  realized_pnl: number | null;
  /** 當日未實現損益 */
  unrealized_pnl: number | null;
  /** 模擬帳本到當日年化報酬 (%) */
  cagr: number | null;
  /** 模擬帳本到當日滾動最大回撤 (%) */
  max_drawdown: number | null;
}
