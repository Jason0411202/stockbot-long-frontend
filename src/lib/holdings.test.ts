import { describe, expect, it } from "vitest";

import type { UnrealizedGainLoss } from "./api/types";
import { groupHoldings, holdingTotals } from "./holdings";

function lot(overrides: Partial<UnrealizedGainLoss> = {}): UnrealizedGainLoss {
  const row = {
    price_date: "2026-12-22",
    price_basis: "close" as const,
    transaction_date: "2026-12-11",
    stock_id: "00830",
    stock_name: "國泰費城半導體",
    transaction_price: 64.1,
    shares: 1760,
    todayClosePrice: 72.4,
    ...overrides,
  };
  const cost = row.transaction_price * row.shares;
  const value = row.todayClosePrice * row.shares;
  return {
    investment_cost: cost,
    now_value: value,
    predict_profit_loss: value - cost,
    predict_profit_rate: 0,
    ...row,
  };
}

describe("groupHoldings", () => {
  it("依股票合併批次，均價與報酬率由總額計算", () => {
    const [holding, ...rest] = groupHoldings([lot({ transaction_date: "2026-12-14", transaction_price: 66.8, shares: 282 }), lot()]);
    expect(rest).toEqual([]);
    expect(holding).toMatchObject({ stockId: "00830", shares: 2042, price: 72.4, priceDate: "2026-12-22" });
    expect(holding.cost).toBeCloseTo(131653.6);
    expect(holding.averageCost).toBeCloseTo(64.4729, 3);
    expect(holding.value).toBeCloseTo(147840.8);
    expect(holding.profitLoss).toBeCloseTo(16187.2);
    expect(holding.profitRate).toBeCloseTo(12.2953, 3);
    expect(holding.lots.map((row) => row.transaction_date)).toEqual(["2026-12-11", "2026-12-14"]);
  });

  it("部位大的排前面", () => {
    const holdings = groupHoldings([lot(), lot({ stock_id: "00631L", todayClosePrice: 105, shares: 5860, transaction_price: 100 })]);
    expect(holdings.map((holding) => holding.stockId)).toEqual(["00631L", "00830"]);
  });

  it("查不到行情（價格為 0）時不把部位當成歸零，現值與損益為 null", () => {
    const [holding] = groupHoldings([lot({ todayClosePrice: 0 })]);
    expect(holding).toMatchObject({ price: null, value: null, profitLoss: null, profitRate: null });
    expect(holding.cost).toBeCloseTo(112816);
  });

  it("沒有持股時是空陣列", () => {
    expect(groupHoldings([])).toEqual([]);
  });
});

describe("holdingTotals", () => {
  it("加總各檔，報酬率由總額計算", () => {
    const totals = holdingTotals(
      groupHoldings([
        lot({ shares: 100, transaction_price: 10, todayClosePrice: 12 }),
        lot({ stock_id: "00631L", shares: 100, transaction_price: 30, todayClosePrice: 27 }),
      ]),
    );
    expect(totals).toMatchObject({ cost: 4000, value: 3900, profitLoss: -100 });
    expect(totals.profitRate).toBeCloseTo(-2.5);
  });

  it("有一檔查不到行情時只留成本，不拿部分的現值充當合計", () => {
    const totals = holdingTotals(groupHoldings([lot(), lot({ stock_id: "00631L", todayClosePrice: 0 })]));
    expect(totals.cost).toBeCloseTo(225632);
    expect(totals).toMatchObject({ value: null, profitLoss: null, profitRate: null });
  });

  it("沒有持股時都是零，報酬率沒有意義", () => {
    expect(holdingTotals([])).toEqual({ cost: 0, value: 0, profitLoss: 0, profitRate: null });
  });
});
