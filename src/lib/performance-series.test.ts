import { describe, expect, it } from "vitest";

import { makePerformanceHistory } from "../../e2e/portfolio-fixture";
import {
  DEFAULT_SELECTED,
  FAMILIES,
  formatByUnit,
  formatTick,
  monthEnds,
  restoreSelection,
  sanitizeSelection,
  selectedFamilies,
  SERIES,
  SERIES_BY_KEY,
} from "./performance-series";

describe("指標目錄", () => {
  it("22 個指標的鍵都唯一，而且各屬於一個存在的族", () => {
    const keys = SERIES.map((series) => series.key);
    expect(keys).toHaveLength(22);
    expect(new Set(keys).size).toBe(keys.length);
    const families = new Set(FAMILIES.map((family) => family.id));
    for (const series of SERIES) {
      expect(families.has(series.family)).toBe(true);
      expect(SERIES_BY_KEY[series.key]).toBe(series);
    }
  });

  it("同一族裡沒有兩個指標用同一個顏色或同一個名稱", () => {
    for (const family of FAMILIES) {
      const members = SERIES.filter((series) => series.family === family.id);
      expect(members.length).toBeGreaterThan(0);
      expect(new Set(members.map((series) => series.color)).size).toBe(members.length);
      expect(new Set(members.map((series) => series.label)).size).toBe(members.length);
    }
  });

  it("預設勾選都是合法的指標", () => {
    expect(sanitizeSelection(DEFAULT_SELECTED)).toEqual([...DEFAULT_SELECTED]);
  });
});

describe("勾選的還原與分組", () => {
  it("濾掉未知 key、保序去重", () => {
    expect(sanitizeSelection(["total_equity", "bogus", "total_equity", "invested"])).toEqual(["total_equity", "invested"]);
    expect(sanitizeSelection(["nope", ""])).toEqual([]);
  });

  it("沒有 cookie 或只是舊版自動寫入的預設值時，用新的預設", () => {
    expect(restoreSelection(null)).toEqual([...DEFAULT_SELECTED]);
    expect(restoreSelection("total_equity,strat_equity,bh_equity,invested")).toEqual([...DEFAULT_SELECTED]);
  });

  it("使用者自己選過的組合與全部取消都保留", () => {
    expect(restoreSelection("cash,total_equity")).toEqual(["cash", "total_equity"]);
    expect(restoreSelection("total_equity,strat_equity,bh_equity")).toEqual(["total_equity", "strat_equity", "bh_equity"]);
    expect(restoreSelection("")).toEqual([]);
  });

  it("依族分組，順序固定、沒有勾選的族不出現", () => {
    const groups = selectedFamilies(["cash_ratio", "bh_equity", "strat_equity"]);
    expect(groups.map(({ family }) => family.id)).toEqual(["assets", "exposure"]);
    expect(groups[0].series.map((series) => series.key)).toEqual(["strat_equity", "bh_equity"]);
    expect(selectedFamilies([])).toEqual([]);
  });
});

describe("數值格式", () => {
  it("提示框用完整數值，金額套用倍率", () => {
    expect(formatByUnit(1234567, "twd")).toBe("1,234,567");
    expect(formatByUnit(1234567, "twd", 10)).toBe("12,345,670");
    expect(formatByUnit(10.7187, "mult")).toBe("10.72 倍");
    expect(formatByUnit(-18.4, "pct")).toBe("−18.40%");
  });

  it("沒有資料時是破折號", () => {
    expect(formatByUnit(null, "twd")).toBe("—");
    expect(formatByUnit(undefined, "pct")).toBe("—");
  });

  it("座標軸用精簡數值", () => {
    expect(formatTick(1_000_000, "twd")).toBe("100 萬");
    expect(formatTick(-20, "pct")).toBe("−20%");
    expect(formatTick(2.5, "mult")).toBe("2.5 倍");
  });
});

describe("monthEnds", () => {
  it("每個月取最後一筆，由新到舊", () => {
    const rows = monthEnds(makePerformanceHistory("2026-09-15"));
    expect(rows.map((row) => row.date)).toEqual(["2026-11-20", "2026-10-30", "2026-09-30"]);
    expect(monthEnds([])).toEqual([]);
  });
});
