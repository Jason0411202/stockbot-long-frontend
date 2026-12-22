"use client";

import useSWR from "swr";

import { getStockHistory, getStockStatistics } from "@/lib/api/endpoints";
import type { StockHistoryPoint, StockStatistic } from "@/lib/api/types";

import { HISTORY_INTERVAL, LIVE_INTERVAL } from "./swr-options";

/** 追蹤標的清單與今日價格。 */
export function useStockStatistics() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StockStatistic[]>(
    "stock_statistic_data",
    () => getStockStatistics(),
    { refreshInterval: LIVE_INTERVAL },
  );
  return { rows: data, error, isLoading, isValidating, refresh: () => mutate() };
}

/** 單一股票的收盤價序列（由舊到新）。 */
export function useStockHistory(stockId: string) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StockHistoryPoint[]>(
    stockId ? ["stock_history", stockId] : null,
    () => getStockHistory(stockId),
    { refreshInterval: HISTORY_INTERVAL },
  );
  return { points: data, error, isLoading, isValidating, refresh: () => mutate() };
}
