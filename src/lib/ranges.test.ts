import { describe, expect, it } from "vitest";

import { needsDailyDetail, rangeStart, sliceRange, TIME_RANGES } from "./ranges";

const points = ["2019-05-03", "2025-12-22", "2026-06-22", "2026-11-22", "2026-12-21", "2026-12-22"].map((date) => ({ date }));

describe("sliceRange", () => {
  it("以序列最後一天為終點往前算，起始日當天也算在內", () => {
    expect(sliceRange(points, "1m").map((p) => p.date)).toEqual(["2026-11-22", "2026-12-21", "2026-12-22"]);
    expect(sliceRange(points, "6m")).toHaveLength(4);
    expect(sliceRange(points, "1y")).toHaveLength(5);
  });

  it("「全部」原樣回傳新陣列；空序列不會出錯", () => {
    expect(sliceRange(points, "all")).toEqual(points);
    expect(sliceRange(points, "all")).not.toBe(points);
    expect(sliceRange([], "1y")).toEqual([]);
  });
});

describe("rangeStart 與選項", () => {
  it("每個選項都有對應的起始日，全部為空字串", () => {
    expect(TIME_RANGES.map(({ value }) => rangeStart("2026-12-22", value))).toEqual([
      "2026-11-22", "2026-09-22", "2026-06-22", "2025-12-22", "2023-12-22", "",
    ]);
  });

  it("只有一年以內的範圍需要逐日資料", () => {
    expect(TIME_RANGES.filter(({ value }) => needsDailyDetail(value)).map(({ value }) => value)).toEqual(["1m", "3m", "6m", "1y"]);
  });
});
