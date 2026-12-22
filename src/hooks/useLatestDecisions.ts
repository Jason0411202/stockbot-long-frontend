"use client";

import { useMemo } from "react";

import type { StrategyMonitorStock } from "@/lib/api/strategy-types";
import { classifySnapshot } from "@/lib/strategy-monitor";

import { useStrategyMonitor } from "./useStrategyMonitor";

/** 最新一次決策裡各檔的狀態（多空、關鍵價位），以股票代號查詢；還沒有決策或讀取失敗時是空的。 */
export function useLatestDecisions(): ReadonlyMap<string, StrategyMonitorStock> {
  const { snapshot, error } = useStrategyMonitor();
  return useMemo(() => {
    const view = classifySnapshot({ snapshot, error }, "");
    return new Map(view.kind === "ready" ? view.snapshot.stocks.map((stock) => [stock.stock_id, stock]) : []);
  }, [snapshot, error]);
}
