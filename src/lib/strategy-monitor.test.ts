import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/client";
import type { StrategyMonitor } from "@/lib/api/strategy-types";

import {
  classifySnapshot,
  HISTORY_NOT_FOUND_CODE,
  MONITOR_UNAVAILABLE_CODE,
  SUPPORTED_SCHEMA_VERSION,
} from "./strategy-monitor";

function snapshot(overrides: Partial<StrategyMonitor> = {}): StrategyMonitor {
  return {
    schema_version: SUPPORTED_SCHEMA_VERSION,
    strategy_version: "abc:123",
    decision_date: "2026-11-20",
    indicator_date: "2026-11-19",
    recorded_at: "2026-11-20T01:10:00Z",
    execution_mode: "live",
    decision_price_basis: "open",
    account: { cash_before: 1, equity: 2, cash_after: 1, holding_value_after: 1 },
    stocks: [],
    ...overrides,
  };
}

describe("classifySnapshot", () => {
  it("有快照且版本與日期相符時是 ready", () => {
    const data = snapshot();
    expect(classifySnapshot({ snapshot: data }, "")).toEqual({ kind: "ready", snapshot: data });
    expect(classifySnapshot({ snapshot: data }, "2026-11-20")).toEqual({ kind: "ready", snapshot: data });
  });

  it("schema_version 不是 2 時回報不相容（優先於日期檢查）", () => {
    expect(classifySnapshot({ snapshot: snapshot({ schema_version: 1 }) }, "")).toEqual({
      kind: "incompatible",
      version: 1,
    });
    expect(classifySnapshot({ snapshot: snapshot({ schema_version: 3 }) }, "2026-01-01")).toEqual({
      kind: "incompatible",
      version: 3,
    });
  });

  it("選定日期與回傳日期不同時回報不符，不沿用別天的內容", () => {
    expect(classifySnapshot({ snapshot: snapshot() }, "2026-11-19")).toEqual({
      kind: "mismatch",
      requested: "2026-11-19",
      received: "2026-11-20",
    });
  });

  it("503 且錯誤代碼是 strategy_monitor_unavailable 才是尚無決策", () => {
    const unavailable = new ApiError("後端回應 503", 503, MONITOR_UNAVAILABLE_CODE);
    expect(classifySnapshot({ error: unavailable }, "")).toEqual({ kind: "unavailable" });
    // 沒有代碼的 503（例如 proxy 的錯誤頁）是一般錯誤，不能說成「正在回放」。
    expect(classifySnapshot({ error: new ApiError("後端回應 503", 503) }, "")).toEqual({ kind: "error" });
    expect(classifySnapshot({ error: new ApiError("後端回應 503", 503, "other_code") }, "")).toEqual({ kind: "error" });
  });

  it("指定日期的 404 加上 strategy_history_not_found 才是該日沒有紀錄；沒指定日期時是一般錯誤", () => {
    const missing = new ApiError("後端回應 404", 404, HISTORY_NOT_FOUND_CODE);
    expect(classifySnapshot({ error: missing }, "2026-10-14")).toEqual({ kind: "notFound", date: "2026-10-14" });
    expect(classifySnapshot({ error: missing }, "")).toEqual({ kind: "error" });
  });

  it("沒有代碼的 404（路由不存在）與 400 invalid_decision_date 都是一般錯誤，不說成沒有紀錄", () => {
    expect(classifySnapshot({ error: new ApiError("後端回應 404", 404) }, "2026-10-14")).toEqual({ kind: "error" });
    expect(classifySnapshot({ error: new ApiError("後端回應 404", 404, "not_found") }, "2026-10-14")).toEqual({ kind: "error" });
    expect(classifySnapshot({ error: new ApiError("後端回應 400", 400, "invalid_decision_date") }, "2026-13-99")).toEqual({
      kind: "error",
    });
  });

  it("其他錯誤是一般錯誤；沒有快照也沒有錯誤就是載入中", () => {
    expect(classifySnapshot({ error: new ApiError("連線失敗") }, "")).toEqual({ kind: "error" });
    expect(classifySnapshot({ error: new Error("boom") }, "2026-10-14")).toEqual({ kind: "error" });
    expect(classifySnapshot({}, "")).toEqual({ kind: "loading" });
  });

  it("背景更新失敗但已有快照時仍顯示快照", () => {
    const data = snapshot();
    expect(classifySnapshot({ snapshot: data, error: new ApiError("x", 500) }, "")).toEqual({
      kind: "ready",
      snapshot: data,
    });
  });
});
