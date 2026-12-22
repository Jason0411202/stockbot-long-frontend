"use client";

import { useMemo } from "react";

import { useStockStatistics } from "./useStocks";

/** 股票代號 → 名稱；還沒載入或讀取失敗時是空的，畫面只顯示代號。 */
export function useStockNames(): ReadonlyMap<string, string> {
  const { rows } = useStockStatistics();
  return useMemo(() => new Map((rows ?? []).map((row) => [row.stock_id, row.stock_name])), [rows]);
}
