/** 後端業務端點的型別化包裝（路徑對應 internal/server/server.go）。 */

import { apiGet } from "./client";
import type {
  StrategyDefinition,
  StrategyMonitor,
  StrategyMonitorHistory,
} from "./strategy-types";
import type {
  PerformanceHistoryPoint,
  PerformanceSummary,
  RealizedGainLoss,
  StockHistoryPoint,
  StockStatistic,
  UnrealizedGainLoss,
} from "./types";

export const ENDPOINTS = {
  unrealized: "/api/get_unrealized_gains_losses",
  realized: "/api/get_realized_gains_losses",
  statistics: "/api/get_stock_statistic_data",
  history: "/api/get_stock_history_data",
  performance: "/api/get_performance_summary",
  performanceHistory: "/api/get_performance_history",
  strategyDefinition: "/api/get_strategy_definition",
  strategyMonitor: "/api/get_strategy_monitor",
  strategyMonitorHistory: "/api/get_strategy_monitor_history",
} as const;

/** 取得目前策略的虛擬碼、參數表與名詞解釋（隨後端設定產生，與是否已有決策無關）。 */
export function getStrategyDefinition(signal?: AbortSignal): Promise<StrategyDefinition> {
  return apiGet<StrategyDefinition>(ENDPOINTS.strategyDefinition, signal);
}

/** 取得某個決策日的決策快照；省略日期時為最新一次決策。 */
export function getStrategyMonitor(date?: string, signal?: AbortSignal): Promise<StrategyMonitor> {
  const query = date ? `?${new URLSearchParams({ date }).toString()}` : "";
  return apiGet<StrategyMonitor>(`${ENDPOINTS.strategyMonitor}${query}`, signal);
}

/**
 * 取得決策日清單（由新到舊）與回放進度（已處理到哪一天、行情到哪一天）。
 * 帶 limit 時只回最新 N 筆（total 仍是全部筆數），用於輕量輪詢；省略則回全部。
 */
export function getStrategyMonitorHistory(
  options: { limit?: number } = {},
  signal?: AbortSignal,
): Promise<StrategyMonitorHistory> {
  const query = options.limit ? `?${new URLSearchParams({ limit: String(options.limit) }).toString()}` : "";
  return apiGet<StrategyMonitorHistory>(`${ENDPOINTS.strategyMonitorHistory}${query}`, signal);
}

export function getUnrealizedGainsLosses(
  signal?: AbortSignal,
): Promise<UnrealizedGainLoss[]> {
  return apiGet<UnrealizedGainLoss[]>(ENDPOINTS.unrealized, signal);
}

export function getRealizedGainsLosses(
  signal?: AbortSignal,
): Promise<RealizedGainLoss[]> {
  return apiGet<RealizedGainLoss[]>(ENDPOINTS.realized, signal);
}

export function getStockStatistics(signal?: AbortSignal): Promise<StockStatistic[]> {
  return apiGet<StockStatistic[]>(ENDPOINTS.statistics, signal);
}

/**
 * 取得單一股票的收盤價歷史序列。
 * 注意：後端 query 參數名為 `stockId`（camelCase，見 controller.go）。
 */
export function getStockHistory(
  stockId: string,
  signal?: AbortSignal,
): Promise<StockHistoryPoint[]> {
  const query = new URLSearchParams({ stockId });
  return apiGet<StockHistoryPoint[]>(`${ENDPOINTS.history}?${query.toString()}`, signal);
}

/** 取得策略績效摘要（本金明細 + 模擬帳本現況 + 全期回測對照）。 */
export function getPerformanceSummary(
  signal?: AbortSignal,
): Promise<PerformanceSummary> {
  return apiGet<PerformanceSummary>(ENDPOINTS.performance, signal);
}

/**
 * 取得統一的逐日績效時間序列（回測 + 模擬帳本同一條時間軸）。
 * 全期資料點很多時後端會取樣；帶 from 只取那天之後的資料，一年左右的範圍就有逐日的細節。
 * 舊版後端會忽略 from，呼叫端仍要自己依範圍裁切。
 * 契約見 docs/backend-request-performance-history.md。
 */
export function getPerformanceHistory(
  options: { from?: string } = {},
  signal?: AbortSignal,
): Promise<PerformanceHistoryPoint[]> {
  const query = options.from ? `?${new URLSearchParams({ from: options.from }).toString()}` : "";
  return apiGet<PerformanceHistoryPoint[]>(`${ENDPOINTS.performanceHistory}${query}`, signal);
}
