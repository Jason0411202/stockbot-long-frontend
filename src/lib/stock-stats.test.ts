import { describe, expect, it } from "vitest";

import { dailyMove, lastSeenText, movingAverage, parseDays, yearRange, YEAR_SESSIONS } from "./stock-stats";

const series = (...prices: number[]) =>
  prices.map((price, index) => ({ date: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10), price }));

describe("dailyMove", () => {
  it("和前一個交易日相比", () => {
    const move = dailyMove(series(70, 74.75, 72.4));
    expect(move?.amount).toBeCloseTo(-2.35);
    expect(move?.rate).toBeCloseTo(-3.1438, 3);
  });

  it("不足兩天或前一天沒有價格時為 null", () => {
    expect(dailyMove(series(70))).toBeNull();
    expect(dailyMove(series(0, 70))).toBeNull();
  });
});

describe("yearRange", () => {
  it("只看最近 252 個交易日，位置介於 0 與 1", () => {
    const old = Array.from({ length: 10 }, () => 999);
    const recent = Array.from({ length: YEAR_SESSIONS }, (_, index) => 10 + (index % 11));
    const range = yearRange(series(...old, ...recent));
    expect(range?.high.price).toBe(20);
    expect(range?.low.price).toBe(10);
    expect(range?.position).toBeCloseTo((recent[recent.length - 1] - 10) / 10);
  });

  it("沒有資料為 null；價格都一樣時不會除以零", () => {
    expect(yearRange([])).toBeNull();
    expect(yearRange(series(5, 5))?.position).toBe(1);
  });
});

describe("movingAverage", () => {
  it("和原序列等長，天數不足的位置是 null", () => {
    expect(movingAverage(series(1, 2, 3, 4), 3)).toEqual([null, null, 2, 3]);
    expect(movingAverage(series(1, 2), 1)).toEqual([1, 2]);
  });
});

describe("文字", () => {
  it("從參數讀出天數", () => {
    expect(parseDays("45 天")).toBe(45);
    expect(parseDays("240天")).toBe(240);
    expect(parseDays("18%／16%")).toBeNull();
    expect(parseDays(undefined)).toBeNull();
  });

  it("上次比現在便宜或貴是多久以前", () => {
    expect(lastSeenText(2)).toBe("2 個交易日前");
    expect(lastSeenText(1312)).toBe("1,312 個交易日前");
    expect(lastSeenText(1)).toBe("前一個交易日");
    expect(lastSeenText(36500)).toBe("有紀錄以來沒有");
  });
});
