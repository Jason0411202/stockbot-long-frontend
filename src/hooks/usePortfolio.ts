"use client";

import useSWR from "swr";

import { getRealizedGainsLosses, getUnrealizedGainsLosses } from "@/lib/api/endpoints";
import type { RealizedGainLoss, UnrealizedGainLoss } from "@/lib/api/types";

import { LIVE_INTERVAL } from "./swr-options";

/** 目前持有的買進批次與帳面損益。 */
export function useUnrealized() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<UnrealizedGainLoss[]>(
    "unrealized_gains_losses",
    () => getUnrealizedGainsLosses(),
    { refreshInterval: LIVE_INTERVAL },
  );
  return { rows: data, error, isLoading, isValidating, refresh: () => mutate() };
}

/** 已經賣出的批次與實際損益。 */
export function useRealized() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<RealizedGainLoss[]>(
    "realized_gains_losses",
    () => getRealizedGainsLosses(),
    { refreshInterval: LIVE_INTERVAL },
  );
  return { rows: data, error, isLoading, isValidating, refresh: () => mutate() };
}
