import { describe, expect, it } from "vitest";

import {
  LAST_DAY,
  makePerformanceHistory,
  makePerformanceSummary,
  makeRealized,
  makeStatistics,
  makeStockHistory,
  makeUnrealized,
} from "../../e2e/portfolio-fixture";
import { LATEST_DATE, makeStrategyMonitor } from "../../e2e/strategy-fixture";
import { groupHoldings, holdingTotals } from "./holdings";
import { yearRange } from "./stock-stats";
import { exitStats, groupExits } from "./trades";

/** 守住 e2e 與本機 mock 用的假資料：各頁的數字能互相對上，畫面檢查才有意義。 */
describe("投資組合 fixture 前後一致", () => {
  const summary = makePerformanceSummary();
  const snapshot = makeStrategyMonitor();

  it("和策略監控是同一天、同一個帳戶", () => {
    expect(LAST_DAY).toBe(LATEST_DATE);
    expect(summary.current_cash).toBeCloseTo(snapshot.account.cash_after, 2);
    expect(summary.holding_value).toBeCloseTo(snapshot.account.holding_value_after, 2);
    expect(summary.total_equity).toBeCloseTo(snapshot.account.equity, 2);
  });

  it("持股＋現金＝總資產，已實現＋未實現＝總損益", () => {
    expect(summary.current_cash + summary.holding_value).toBeCloseTo(summary.total_equity, 2);
    expect(summary.realized_pnl + summary.unrealized_pnl).toBeCloseTo(summary.total_pnl, 2);
    const [holding] = groupHoldings(makeUnrealized());
    expect(holding.shares).toBe(5860);
    expect(holdingTotals([holding]).value).toBeCloseTo(summary.holding_value, 2);
  });

  it("出場次數與策略監控的停利紀錄一致", () => {
    const stats = exitStats(groupExits(makeRealized()));
    expect(stats).toMatchObject({ count: 7, wins: 4 });
    const stop = snapshot.stocks[1].order!;
    const [latest] = groupExits(makeRealized());
    expect(latest).toMatchObject({ date: LATEST_DATE, shares: stop.shares });
    expect(latest.sellPrice).toBeCloseTo(stop.price, 2);
  });

  it("股價的最後一天與近一年最高和策略監控相同", () => {
    for (const stock of snapshot.stocks) {
      const history = makeStockHistory(stock.stock_id);
      expect(history.at(-1)).toEqual({ date: LAST_DAY, price: stock.decision_price });
      expect(yearRange(history)?.high.price).toBe(stock.levels?.find((level) => level.id === "high")?.price);
    }
    expect(makeStockHistory("9999")).toEqual([]);
    expect(makeStatistics().map((row) => row.today_price)).toEqual([105.4, 20.35]);
  });

  it("績效走勢：全期取樣、帶 from 為逐日，最後一筆等於摘要", () => {
    const full = makePerformanceHistory();
    const daily = makePerformanceHistory("2025-11-20");
    expect(full.length).toBeLessThan(450);
    expect(daily[0].date).toBe("2025-11-20");
    expect(daily.length).toBeGreaterThan(250);
    for (const series of [full, daily]) expect(series.at(-1)?.total_equity).toBeCloseTo(summary.total_equity, 2);
    expect(summary.backtest?.annual_returns).toHaveLength(8);
  });
});
