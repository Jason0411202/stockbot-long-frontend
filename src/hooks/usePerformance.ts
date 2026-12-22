"use client";

import useSWR from "swr";

import { getPerformanceHistory, getPerformanceSummary } from "@/lib/api/endpoints";
import type { PerformanceHistoryPoint, PerformanceSummary } from "@/lib/api/types";

import { HISTORY_INTERVAL, LIVE_INTERVAL } from "./swr-options";

/** 績效摘要：帳戶現況、當日變動與全期回測對照。 */
export function usePerformanceSummary() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<PerformanceSummary>(
    "performance_summary",
    () => getPerformanceSummary(),
    { refreshInterval: LIVE_INTERVAL },
  );
  return { summary: data, error, isLoading, isValidating, refresh: () => mutate() };
}

/** 逐日績效（由舊到新）：全期序列由後端取樣；帶 from 時只取那天之後，一年左右就是逐日資料。 */
export function usePerformanceHistory(from = "") {
  const { data, error, isLoading, isValidating, mutate } = useSWR<PerformanceHistoryPoint[]>(
    ["performance_history", from],
    () => getPerformanceHistory(from ? { from } : {}),
    { refreshInterval: HISTORY_INTERVAL, keepPreviousData: true },
  );
  return { points: data, error, isLoading, isValidating, refresh: () => mutate() };
}
