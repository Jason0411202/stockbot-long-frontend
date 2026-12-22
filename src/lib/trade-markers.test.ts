import { describe, expect, it } from "vitest";

import { tradeMarkers } from "./trade-markers";
import type { Trade } from "./trades";

const trade = (date: string, side: Trade["side"], amount: number): Trade => ({
  date,
  stockId: "00830",
  stockName: "",
  side,
  shares: amount / 10,
  price: 10,
  amount,
});

describe("tradeMarkers", () => {
  const dates = ["2026-01-05", "2026-01-06", "2026-01-07"];

  it("對到圖上的日期；沒有收盤價的那天略過", () => {
    const markers = tradeMarkers(dates, [trade("2026-01-08", "buy", 100), trade("2026-01-06", "sell", 100)], new Set());
    expect(markers).toHaveLength(1);
    expect(markers[0]).toMatchObject({ index: 1, value: 10, side: "sell", hollow: false });
  });

  it("面積和金額成正比，最大的一筆用最大的尺寸", () => {
    const [large, small] = tradeMarkers(dates, [trade("2026-01-05", "buy", 400), trade("2026-01-06", "buy", 100)], new Set());
    expect(large.size).toBe(17);
    expect(small.size).toBe(12);
  });

  it("還持有的買進是實心，已經賣掉的是空心", () => {
    const markers = tradeMarkers(
      dates,
      [trade("2026-01-05", "buy", 100), trade("2026-01-06", "buy", 100)],
      new Set(["2026-01-06"]),
    );
    expect(markers.map((marker) => marker.hollow)).toEqual([true, false]);
  });

  it("沒有交易時是空的", () => {
    expect(tradeMarkers(dates, [], new Set())).toEqual([]);
  });
});
