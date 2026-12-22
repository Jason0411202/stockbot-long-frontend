import { describe, expect, it } from "vitest";

import type { StrategyLevel } from "./api/strategy-types";
import { buildLadder, distanceTo, levelEffect, nextLevels, stopLevel } from "./levels";

const level = (id: string, price: number): StrategyLevel => ({ id, label: id, price, note: "" });
const levels = [level("high", 100.6), level("regime", 74.81), level("entry", 67.7), level("stop", 67.53), level("tier5", 56.34), level("tier6", 45.27)];

const outline = (rows: ReturnType<typeof buildLadder>) => rows.map((row) => (row.kind === "price" ? "現價" : row.level.id));

describe("buildLadder", () => {
  it("由高到低排列，現價插在它該在的位置，並算出還差幾 %", () => {
    const rows = buildLadder(levels, 72.4);
    expect(outline(rows)).toEqual(["high", "regime", "現價", "entry", "stop", "tier5", "tier6"]);
    const stop = rows.find((row) => row.kind === "level" && row.level.id === "stop");
    expect(stop?.kind === "level" && stop.distance).toBeCloseTo(-6.7265, 3);
  });

  it("現價高於或低於所有價位時排在最上或最下；剛好相等時價位在上", () => {
    expect(outline(buildLadder(levels, 120))[0]).toBe("現價");
    expect(outline(buildLadder(levels, 10)).at(-1)).toBe("現價");
    expect(outline(buildLadder([level("stop", 67.53)], 67.53))).toEqual(["stop", "現價"]);
  });

  it("沒有現價時只列價位，不算距離", () => {
    for (const price of [null, 0]) {
      const rows = buildLadder(levels, price);
      expect(rows).toHaveLength(levels.length);
      expect(rows.every((row) => row.kind === "level" && row.distance === null)).toBe(true);
    }
  });
});

describe("nextLevels", () => {
  it("去掉近一年最高，試單只留往下遇到的第一階", () => {
    expect(nextLevels(levels, 72.4).map((row) => row.id)).toEqual(["regime", "entry", "stop", "tier5"]);
    expect(nextLevels(levels, 50).map((row) => row.id)).toEqual(["regime", "entry", "stop", "tier6"]);
    expect(nextLevels(levels, null).map((row) => row.id)).toEqual(["regime", "entry", "stop", "tier5"]);
  });
});

describe("levelEffect", () => {
  it("停利是賣、買進上限與試單是買，不認得的代號只供參考", () => {
    expect(["stop", "entry", "tier3", "regime", "high", "未來新增"].map((id) => levelEffect(level(id, 1)))).toEqual([
      "sell", "buy", "buy", "regime", "none", "none",
    ]);
  });
});

describe("距離與停利線", () => {
  it("往上為正、往下為負", () => {
    expect(distanceTo(100, 110)).toBeCloseTo(10);
    expect(distanceTo(100, 90)).toBeCloseTo(-10);
  });

  it("舊版後端沒有價位清單時不會出錯", () => {
    expect(stopLevel(levels)?.price).toBe(67.53);
    expect(stopLevel(undefined)).toBeUndefined();
    expect(stopLevel([])).toBeUndefined();
  });
});
