import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getPerformanceHistory,
  getStockHistory,
  getStrategyDefinition,
  getStrategyMonitor,
  getStrategyMonitorHistory,
} from "./endpoints";

/** 攔截 fetch，回傳呼叫時的完整 URL。 */
function stubFetch() {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  vi.stubGlobal("fetch", fetchMock);
  return () => fetchMock.mock.calls.map((call) => String(call[0]));
}

describe("端點的路徑與查詢參數", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_BACKEND_URL", "http://localhost:8080"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("策略定義沒有查詢參數", async () => {
    const urls = stubFetch();
    await getStrategyDefinition();
    expect(urls()).toEqual(["http://localhost:8080/api/get_strategy_definition"]);
  });

  it("決策快照：省略日期是最新，帶日期時用 date 參數", async () => {
    const urls = stubFetch();
    await getStrategyMonitor();
    await getStrategyMonitor("");
    await getStrategyMonitor("2026-11-20");
    expect(urls()).toEqual([
      "http://localhost:8080/api/get_strategy_monitor",
      "http://localhost:8080/api/get_strategy_monitor",
      "http://localhost:8080/api/get_strategy_monitor?date=2026-11-20",
    ]);
  });

  it("決策日清單：省略 limit 取全部，帶 limit 只取最新 N 筆", async () => {
    const urls = stubFetch();
    await getStrategyMonitorHistory();
    await getStrategyMonitorHistory({});
    await getStrategyMonitorHistory({ limit: 30 });
    expect(urls()).toEqual([
      "http://localhost:8080/api/get_strategy_monitor_history",
      "http://localhost:8080/api/get_strategy_monitor_history",
      "http://localhost:8080/api/get_strategy_monitor_history?limit=30",
    ]);
  });

  it("績效走勢：省略 from 取全期，帶 from 只取那天之後", async () => {
    const urls = stubFetch();
    await getPerformanceHistory();
    await getPerformanceHistory({ from: "" });
    await getPerformanceHistory({ from: "2025-11-20" });
    expect(urls()).toEqual([
      "http://localhost:8080/api/get_performance_history",
      "http://localhost:8080/api/get_performance_history",
      "http://localhost:8080/api/get_performance_history?from=2025-11-20",
    ]);
  });

  it("歷史股價：參數名稱是 stockId", async () => {
    const urls = stubFetch();
    await getStockHistory("00631L");
    expect(urls()).toEqual(["http://localhost:8080/api/get_stock_history_data?stockId=00631L"]);
  });
});
