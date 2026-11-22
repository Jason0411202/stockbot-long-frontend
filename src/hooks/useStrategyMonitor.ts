"use client";

import { useEffect, useRef } from "react";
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
import { isReplaying, RECENT_DECISIONS_LIMIT } from "@/lib/strategy-history";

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

/**
 * 取得最近的決策日（只要最新 RECENT_DECISIONS_LIMIT 筆）與回放進度、決策日總數；這是頁面持續輪詢的輕量請求，
 * 回放中每 10 秒更新，完成後每 60 秒。完整清單由 useStrategyMonitorDates 另外讀取。
 */
export function useStrategyMonitorHistory() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StrategyMonitorHistory>(
    [ENDPOINTS.strategyMonitorHistory, "recent"],
    () => getStrategyMonitorHistory({ limit: RECENT_DECISIONS_LIMIT }),
    {
      revalidateOnFocus: true,
      refreshInterval: (history) => (isReplaying(history) ? 10_000 : 60_000),
      shouldRetryOnError: false,
    },
  );
  return { history: data, error, isLoading, isValidating, refresh: () => mutate() };
}

/**
 * 取得完整決策日清單（由新到舊），供日期下拉與前一天／後一天使用。
 * 清單可能上千筆，所以不跟著輪詢：只在載入時與回到分頁時讀取，
 * 另外當輕量輪詢回報的簽名（決策日數量與最新日）改變時才重抓一次。
 */
export function useStrategyMonitorDates(signature: string) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<StrategyMonitorHistory>(
    [ENDPOINTS.strategyMonitorHistory, "all"],
    () => getStrategyMonitorHistory(),
    { revalidateOnFocus: true, shouldRetryOnError: false },
  );

  // 簽名第一次出現時不重抓（完整清單正在一起載入）；之後改變才重抓。
  const seen = useRef("");
  useEffect(() => {
    if (!signature) return;
    if (seen.current && seen.current !== signature) void mutate().catch(() => undefined);
    seen.current = signature;
  }, [signature, mutate]);

  return { dates: data, error, isLoading, isValidating, refresh: () => mutate() };
}
