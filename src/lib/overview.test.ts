import { describe, expect, it } from "vitest";

import type { PerformanceHistoryPoint } from "./api/types";
import type { Holding } from "./holdings";
import { allocation, equitySeries } from "./overview";

const point = (date: string, ledger: number | null) =>
  ({ date, invested: 100, strat_equity: 110, bh_equity: 105, total_equity: ledger }) as PerformanceHistoryPoint;

describe("equitySeries", () => {
  it("帳本涵蓋整段期間時用帳本，並乘上顯示倍率", () => {
    const series = equitySeries([point("2026-01-02", 111), point("2026-01-05", 112)], 10);
    expect(series).toEqual({
      dates: ["2026-01-02", "2026-01-05"],
      strategy: [1110, 1120],
      benchmark: [1050, 1050],
      invested: [1000, 1000],
    });
  });

  it("帳本只有後半段時整條改用回測，不把兩種來源接在一起", () => {
    expect(equitySeries([point("2026-01-02", null), point("2026-01-05", 112)], 1).strategy).toEqual([110, 110]);
  });
});

describe("allocation", () => {
  const holding = (stockId: string, value: number | null) => ({ stockId, value }) as Holding;

  it("各檔持股與現金占總資產的比例", () => {
    expect(allocation([holding("00830", 200)], 1000, 800)).toEqual([
      { key: "00830", label: "00830", ratio: 20, kind: "holding" },
      { key: "cash", label: "現金", ratio: 80, kind: "cash" },
    ]);
  });

  it("沒有行情的持股不列；總資產不是正數時沒有配置", () => {
    expect(allocation([holding("00830", null)], 1000, 1000).map((part) => part.key)).toEqual(["cash"]);
    expect(allocation([], 0, 0)).toEqual([]);
  });
});
