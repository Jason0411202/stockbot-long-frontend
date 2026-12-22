import { describe, expect, it } from "vitest";

import { areaPath, linePath, nearestIndex, spreadLabels } from "./path";
import { linearScale, linearTicks, logScale, logTicks, niceDomain, valueDomain } from "./scale";
import { timeTicks } from "./time";

describe("數值軸", () => {
  it("線性刻度取整齊的間距，沒有浮點誤差", () => {
    expect(linearTicks([0, 1_071_867], 4)).toEqual([0, 500_000, 1_000_000]);
    expect(linearTicks([-51.7, 0], 4)).toEqual([-40, -20, 0]);
    expect(linearTicks([0, 0.35], 4)).toEqual([0, 0.1, 0.2, 0.3]);
    expect(linearTicks([5, 5], 4)).toEqual([5]);
    // 間距跳到 100 萬會只剩兩條，退回 50 萬。
    expect(linearTicks([-90_000, 1_420_000], 3)).toEqual([0, 500_000, 1_000_000]);
  });

  it("對數刻度用 1、2、5 的倍數，範圍太窄時退回線性刻度", () => {
    expect(logTicks([90_000, 1_400_000], 5)).toEqual([100_000, 200_000, 500_000, 1_000_000]);
    expect(logTicks([20, 30], 4)).toEqual([20, 22.5, 25, 27.5, 30]);
  });

  it("對數比例尺：漲一倍的高度相同", () => {
    const y = logScale([1, 16], [100, 0]);
    expect(y(2) - y(4)).toBeCloseTo(y(4) - y(8));
    expect(y(1)).toBeCloseTo(100);
    expect(y(16)).toBeCloseTo(0);
  });

  it("沒有寬度的範圍落在中間，不會除以零", () => {
    expect(linearScale([3, 3], [100, 0])(3)).toBe(50);
  });

  it("範圍上下留白，但全為正或全為負的資料不跨過 0", () => {
    expect(valueDomain([1, 100], { kind: "linear" })![0]).toBe(0);
    expect(valueDomain([-30, -1], { kind: "linear" })![1]).toBe(0);
    const [low, high] = valueDomain([40, 60], { kind: "linear" })!;
    expect(low).toBeCloseTo(38.8);
    expect(high).toBeCloseTo(61.2);
  });

  it("可以強制包含某個值；對數軸忽略非正數；沒有資料時為 null", () => {
    expect(valueDomain([40, 60], { kind: "linear", include: [0] })![0]).toBe(0);
    expect(valueDomain([-5, 10, 100], { kind: "log", include: [0] })![0]).toBeGreaterThan(5);
    expect(valueDomain([], { kind: "linear" })).toBeNull();
    expect(valueDomain([-1], { kind: "log" })).toBeNull();
  });
});

describe("範圍收在刻度上", () => {
  it("離刻度不到半格才延伸，刻度會落在上下緣", () => {
    expect(niceDomain([-47.6, 0], 3)).toEqual([-47.6, 0]);
    expect(niceDomain([-52, 0], 3)).toEqual([-60, 0]);
    expect(niceDomain([0, 1_420_000], 5)).toEqual([0, 1_500_000]);
  });

  it("資料沒有寬度時原樣回傳", () => {
    expect(niceDomain([5, 5], 4)).toEqual([5, 5]);
  });
});

describe("時間軸刻度", () => {
  it("多年範圍用年份", () => {
    expect(timeTicks("2019-05-03", "2026-12-22", 8).map((tick) => tick.label)).toEqual([
      "2020", "2021", "2022", "2023", "2024", "2025", "2026",
    ]);
  });

  it("一年範圍用月份，一月改標年份", () => {
    expect(timeTicks("2025-12-22", "2026-12-22", 7).map((tick) => tick.label)).toEqual([
      "2026", "3月", "5月", "7月", "9月", "11月",
    ]);
  });

  it("兩個月以內用每週的星期一", () => {
    const ticks = timeTicks("2026-11-22", "2026-12-22", 6);
    expect(ticks.map((tick) => tick.label)).toEqual(["11/23", "11/30", "12/07", "12/14", "12/21"]);
    expect(ticks.every((tick) => new Date(tick.date).getUTCDay() === 1)).toBe(true);
  });

  it("刻度數不超過上限，起訖相同時沒有刻度", () => {
    for (const max of [2, 3, 4, 6, 9]) {
      for (const start of ["2016-01-04", "2024-07-01", "2026-06-22", "2026-10-25", "2026-12-01"]) {
        expect(timeTicks(start, "2026-12-22", max).length).toBeLessThanOrEqual(max + 1);
      }
    }
    expect(timeTicks("2026-12-22", "2026-12-22", 5)).toEqual([]);
  });
});

describe("線條與游標", () => {
  it("null 讓線斷開，單獨的點仍看得見", () => {
    expect(linePath([0, 10, 20, 30], [1, 2, null, 4])).toBe("M0,1L10,2M30,4h0.1");
    expect(linePath([0, 10, 20], [1, null, 3])).toBe("M0,1h0.1M20,3h0.1");
    expect(linePath([], [])).toBe("");
  });

  it("填色區塊逐段封閉到基準線", () => {
    expect(areaPath([0, 10, 20, 30], [1, 2, null, 4], 50)).toBe("M0,1L10,2L10,50L0,50ZM30,4L30,50L30,50Z");
  });

  it("找最接近的索引，超出兩端時取邊界", () => {
    const xs = [0, 10, 20, 30];
    expect([-5, 4, 5, 6, 14.9, 99].map((x) => nearestIndex(xs, x))).toEqual([0, 0, 0, 1, 1, 3]);
    expect(nearestIndex([], 3)).toBe(-1);
  });

  it("線尾標籤太近時推開，並留在範圍內", () => {
    const spread = spreadLabels([{ key: "a", y: 50 }, { key: "b", y: 52 }, { key: "c", y: 98 }], 14, 0, 100);
    expect(spread.get("a")).toBe(50);
    expect(spread.get("b")).toBe(64);
    expect(spread.get("c")).toBe(98);
    const bottom = spreadLabels([{ key: "a", y: 95 }, { key: "b", y: 99 }], 14, 0, 100);
    expect(bottom.get("b")).toBe(100);
    expect(bottom.get("a")).toBe(86);
  });
});
