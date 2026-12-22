import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/client";

import { retryDelay, shouldRetry } from "./swr-options";

describe("失敗重試", () => {
  it("連不上與 5xx 會重試，4xx 不會", () => {
    expect(shouldRetry(new ApiError("連不上"))).toBe(true);
    expect(shouldRetry(new ApiError("尚無決策", 503, "strategy_monitor_unavailable"))).toBe(true);
    expect(shouldRetry(new Error("未知"))).toBe(true);
    expect(shouldRetry(new ApiError("沒有紀錄", 404))).toBe(false);
    expect(shouldRetry(new ApiError("日期錯誤", 400))).toBe(false);
  });

  it("間隔逐次加倍，最長一分鐘", () => {
    expect([1, 2, 3, 4, 5, 20].map(retryDelay)).toEqual([5_000, 10_000, 20_000, 40_000, 60_000, 60_000]);
  });
});
