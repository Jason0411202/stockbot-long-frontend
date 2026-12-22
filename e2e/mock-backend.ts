/**
 * 假後端：依網址回應前端用到的全部 API。
 * e2e 用 mockBackend 攔截瀏覽器的請求；scripts/mock-backend.mjs 用 respond 在本機提供整個後端。
 * 匯入一律寫副檔名，Node 才能直接執行這個檔案。
 */

import type { Page } from "@playwright/test";

import {
  makePerformanceHistory,
  makePerformanceSummary,
  makeRealized,
  makeStatistics,
  makeStockHistory,
  makeUnrealized,
} from "./portfolio-fixture.ts";
import {
  LATEST_DATE,
  hasStrategyMonitor,
  historyNotFoundBody,
  makeEmptyReplayHistory,
  makeLongStrategyMonitorHistory,
  makeReplayHistory,
  makeStrategyDefinition,
  makeStrategyMonitor,
  makeStrategyMonitorHistory,
  monitorUnavailableBody,
} from "./strategy-fixture.ts";

/** 一次回應；狀態碼預設 200。 */
export interface Reply {
  status?: number;
  json?: unknown;
  /** 要原封不動回傳的 JSON 文字。 */
  body?: string;
}

/** 情境：unavailable 還沒有任何決策；replay 回放中，只處理到 2026-10-30；long 決策日清單有 1,800 筆。 */
export type MockState = "ok" | "unavailable" | "replay" | "long";

const REPLAY_CUTOFF = "2026-10-30";

/** 依路徑、查詢參數與情境產生回應；沒有的路徑回 404。 */
export function respond(url: string | URL, state: MockState = "ok"): Reply {
  const { pathname, searchParams } = new URL(url, "http://mock");
  switch (pathname) {
    case "/api/get_strategy_definition":
      return { json: makeStrategyDefinition() };
    case "/api/get_strategy_monitor_history": {
      // limit 只回最新 N 筆，total 仍是全部筆數；省略則回全部。
      const limit = Number(searchParams.get("limit")) || undefined;
      if (state === "unavailable") return { json: makeEmptyReplayHistory() };
      if (state === "replay") return { json: makeReplayHistory(REPLAY_CUTOFF, limit) };
      return { json: state === "long" ? makeLongStrategyMonitorHistory(1800, limit) : makeStrategyMonitorHistory(limit) };
    }
    case "/api/get_strategy_monitor": {
      if (state === "unavailable") return { status: 503, json: monitorUnavailableBody };
      const date = searchParams.get("date") ?? (state === "replay" ? REPLAY_CUTOFF : LATEST_DATE);
      return hasStrategyMonitor(date) ? { json: makeStrategyMonitor(date) } : { status: 404, json: historyNotFoundBody };
    }
    case "/api/get_performance_summary":
      return { json: makePerformanceSummary() };
    case "/api/get_performance_history":
      return { json: makePerformanceHistory(searchParams.get("from") ?? "") };
    case "/api/get_unrealized_gains_losses":
      return { json: makeUnrealized() };
    case "/api/get_realized_gains_losses":
      return { json: makeRealized() };
    case "/api/get_stock_statistic_data":
      return { json: makeStatistics() };
    case "/api/get_stock_history_data":
      return { json: makeStockHistory(searchParams.get("stockId") ?? "") };
    default:
      return { status: 404, json: { error: "not_found" } };
  }
}

/** 改寫個別端點的回應；鍵是端點名稱（路徑最後一段）。 */
export type Overrides = Record<string, ((url: URL) => Reply | Promise<Reply>) | undefined>;

/** 攔截頁面的全部 API 請求。回傳收到的請求（端點名稱加查詢字串），用來確認頁面帶了哪些參數。 */
export async function mockBackend(page: Page, overrides: Overrides = {}): Promise<string[]> {
  const requests: string[] = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const endpoint = url.pathname.split("/").pop() ?? "";
    requests.push(endpoint + url.search);
    const reply = await (overrides[endpoint]?.(url) ?? respond(url));
    await route.fulfill({ contentType: "application/json; charset=utf-8", ...reply });
  });
  return requests;
}
