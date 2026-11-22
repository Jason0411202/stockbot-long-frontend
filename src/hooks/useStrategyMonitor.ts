"use client";

import useSWR from "swr";

import {
  ENDPOINTS,
  getStrategyDefinition,
  getStrategyMonitor,
  getStrategyMonitorHistory,
} from "@/lib/api/endpoints";
import type {
  StrategyDefinition,
  StrategyMonitor,
  StrategyMonitorHistory,
} from "@/lib/api/strategy-types";
import { isReplaying } from "@/lib/strategy-history";

/** 取得策略定義（虛擬碼、參數表、名詞）；內容只隨後端設定改變，回到分頁時重新確認即可。 */
export function useStrategyDefinition() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StrategyDefinition>(
    ENDPOINTS.strategyDefinition,
    () => getStrategyDefinition(),
    { revalidateOnFocus: true, shouldRetryOnError: false },
  );
  return { definition: data, error, isLoading, isValidating, refresh: () => mutate() };
}

/**
 * 取得某個決策日的快照；date 為空字串時是「跟隨最新」：每 60 秒與回到分頁時更新。
 * 選定過去日期後只讀一次，不輪詢；切換日期時立即丟掉舊快照，避免殘留另一天的內容。
 */
export function useStrategyMonitor(date = "") {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StrategyMonitor>(
    [ENDPOINTS.strategyMonitor, date],
    () => getStrategyMonitor(date),
    {
      revalidateOnFocus: !date,
      refreshInterval: date ? 0 : 60_000,
      shouldRetryOnError: false,
      keepPreviousData: false,
    },
  );
  return { snapshot: data, error, isLoading, isValidating, refresh: () => mutate() };
}

/** 取得決策日清單與回放進度；回放中每 10 秒更新，完成後每 60 秒。 */
export function useStrategyMonitorHistory() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StrategyMonitorHistory>(
    ENDPOINTS.strategyMonitorHistory,
    () => getStrategyMonitorHistory(),
    {
      revalidateOnFocus: true,
      refreshInterval: (history) => (isReplaying(history) ? 10_000 : 60_000),
      shouldRetryOnError: false,
    },
  );
  return { history: data, error, isLoading, isValidating, refresh: () => mutate() };
}
