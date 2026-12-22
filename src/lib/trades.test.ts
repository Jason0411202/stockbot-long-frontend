import { describe, expect, it } from "vitest";

import type { StrategyHistoryEntry } from "./api/strategy-types";
import type { RealizedGainLoss, UnrealizedGainLoss } from "./api/types";
import { collectTrades, exitStats, groupExits, ruleLabel } from "./trades";

function sold(buyDate: string, sellDate: string, shares: number, buy: number, sell: number, stockId = "00830"): RealizedGainLoss {
  return {
    buy_date: buyDate,
    sell_date: sellDate,
    stock_id: stockId,
    stock_name: stockId === "00830" ? "國泰費城半導體" : "元大台灣50正2",
    purchase_price: buy,
    sell_price: sell,
    investment_cost: shares * buy,
    revenue: shares * sell,
    profit_loss: shares * (sell - buy),
    profit_rate: (sell / buy - 1) * 100,
    shares,
  };
}

function held(date: string, shares: number, price: number, stockId = "00830"): UnrealizedGainLoss {
  return {
    transaction_date: date,
    stock_id: stockId,
    stock_name: "國泰費城半導體",
    transaction_price: price,
    investment_cost: shares * price,
    shares,
    todayClosePrice: price,
    now_value: shares * price,
    predict_profit_loss: 0,
    predict_profit_rate: 0,
  };
}

function decided(date: string, actions: StrategyHistoryEntry["actions"]): StrategyHistoryEntry {
  return { decision_date: date, execution_mode: "live", recorded_at: `${date}T01:10:00Z`, summary: "", idle: false, actions };
}

describe("groupExits", () => {
  it("同一天賣出同一檔的批次合成一次出場，均價與報酬率依總額計算", () => {
    const [exit] = groupExits([sold("2026-03-02", "2026-06-01", 100, 10, 15), sold("2026-01-05", "2026-06-01", 300, 20, 15)]);
    expect(exit).toMatchObject({ date: "2026-06-01", shares: 400, cost: 7000, revenue: 6000, profitLoss: -1000 });
    expect(exit.averageCost).toBe(17.5);
    expect(exit.sellPrice).toBe(15);
    expect(exit.profitRate).toBeCloseTo(-14.2857, 3);
    // 持有天數從最早的買進算起，批次由早到晚。
    expect(exit.firstBuyDate).toBe("2026-01-05");
    expect(exit.holdingDays).toBe(147);
    expect(exit.lots.map((lot) => lot.buy_date)).toEqual(["2026-01-05", "2026-03-02"]);
  });

  it("不同股票或不同日期分開，由新到舊，並從決策清單查出原因", () => {
    const exits = groupExits(
      [sold("2026-01-05", "2026-06-01", 1, 10, 11), sold("2026-01-05", "2026-06-01", 1, 10, 9, "00631L"), sold("2026-01-05", "2026-07-01", 1, 10, 12)],
      [decided("2026-07-01", [{ stock_id: "00830", side: "sell", rule: "sell.stop" }])],
    );
    expect(exits.map((exit) => `${exit.date} ${exit.stockId}`)).toEqual(["2026-07-01 00830", "2026-06-01 00631L", "2026-06-01 00830"]);
    expect(exits.map((exit) => exit.rule)).toEqual(["sell.stop", undefined, undefined]);
  });

  it("成本或股數為 0 時不會變成 NaN", () => {
    const [exit] = groupExits([sold("2026-01-05", "2026-06-01", 0, 10, 11)]);
    expect([exit.profitRate, exit.averageCost, exit.sellPrice]).toEqual([0, 0, 0]);
  });
});

describe("collectTrades", () => {
  it("同一筆買進分次賣掉時，還原成一筆買進", () => {
    const trades = collectTrades(
      [held("2026-01-05", 50, 10)],
      [sold("2026-01-05", "2026-03-01", 30, 10, 12), sold("2026-01-05", "2026-04-01", 20, 10, 9)],
    );
    const buys = trades.filter((trade) => trade.side === "buy");
    expect(buys).toHaveLength(1);
    expect(buys[0]).toMatchObject({ date: "2026-01-05", shares: 100, amount: 1000, price: 10 });
    expect(buys[0].profitLoss).toBeUndefined();
    expect(trades.filter((trade) => trade.side === "sell").map((trade) => trade.profitLoss)).toEqual([-20, 60]);
  });

  it("由新到舊；同一天先賣後買，所以買進排在上面", () => {
    const trades = collectTrades([held("2026-03-01", 10, 10)], [sold("2026-01-05", "2026-03-01", 30, 10, 12, "00631L")], [
      decided("2026-03-01", [{ stock_id: "00830", side: "buy", rule: "buy.bear.probe" }, { stock_id: "00631L", side: "sell", rule: "sell.trim" }]),
    ]);
    expect(trades.map((trade) => `${trade.date} ${trade.side} ${ruleLabel(trade.rule, trade.side)}`)).toEqual([
      "2026-03-01 buy 空頭試單",
      "2026-03-01 sell 轉空頭減碼",
      "2026-01-05 buy 買進",
    ]);
  });
});

describe("exitStats", () => {
  it("分開計算賺與賠的平均報酬率，並找出最好與最差的一次", () => {
    const exits = groupExits([
      sold("2026-01-01", "2026-02-01", 10, 10, 15),
      sold("2026-01-01", "2026-03-01", 100, 10, 11),
      sold("2026-01-01", "2026-04-01", 10, 10, 8),
      sold("2026-01-01", "2026-05-01", 10, 10, 10),
    ]);
    const stats = exitStats(exits);
    expect(stats).toMatchObject({ count: 4, wins: 2 });
    expect(stats.averageWin).toBeCloseTo(30);
    expect(stats.averageLoss).toBeCloseTo(-20);
    expect(stats.best?.date).toBe("2026-03-01");
    expect(stats.worst?.date).toBe("2026-04-01");
  });

  it("沒有出場時都是空值", () => {
    expect(exitStats([])).toEqual({
      count: 0,
      wins: 0,
      cost: 0,
      profitLoss: 0,
      profitRate: 0,
      averageWin: null,
      averageLoss: null,
      best: null,
      worst: null,
    });
  });
});
