import { describe, expect, it } from "vitest";

import { LATEST_DATE, makeStrategyMonitor, makeUnavailableStockMonitor } from "../../e2e/strategy-fixture";
import type { BacktestPerformance, UnrealizedGainLoss } from "./api/types";
import { groupHoldings } from "./holdings";
import {
  drawdownSentence,
  exitSentence,
  holdingSentence,
  performanceSentence,
  quoteSentence,
  statusSentences,
  valuationText,
} from "./narrative";

describe("statusSentences", () => {
  it("有賣出、多空不同時逐檔列出", () => {
    expect(statusSentences(makeStrategyMonitor(), { heldIds: ["00631L"], cashRatio: 43.57 }, LATEST_DATE)).toEqual({
      trading: "今天賣出 00830 2,447 股。",
      standing: "00631L 多頭、00830 空頭，持有 00631L，現金占 44%。",
    });
  });

  it("沒有買賣、不是今天時用日期開頭", () => {
    const snapshot = makeStrategyMonitor("2026-11-19");
    expect(statusSentences(snapshot, { heldIds: ["00631L", "00830"], cashRatio: 10 }, "2026-11-21")).toEqual({
      trading: "11/19 沒有買賣。",
      standing: "00631L 多頭、00830 空頭，兩檔都有持股，現金占 10%。",
    });
  });

  it("方向一致時合起來說；沒有持股時說全部是現金", () => {
    const snapshot = makeStrategyMonitor("2026-11-19");
    snapshot.stocks[0].bull = false;
    expect(statusSentences(snapshot, { heldIds: [], cashRatio: 100 }, "2026-11-19").standing).toBe(
      "兩檔都是空頭，目前沒有持股，全部是現金。",
    );
  });

  it("無法評估的股票不說成空頭；還不知道部位時只說多空", () => {
    expect(statusSentences(makeUnavailableStockMonitor(), null, LATEST_DATE)).toEqual({
      trading: "今天沒有買賣。",
      standing: "00631L 多頭。",
    });
  });
});

describe("valuationText", () => {
  it("說明用哪一天的什麼價格計算", () => {
    expect(valuationText("2026-12-22", "close", "2026-12-22")).toBe("以今天的收盤價計算");
    expect(valuationText("2026-12-22", "opening_fill", "2026-12-22")).toBe("以今天的開盤成交價計算");
    expect(valuationText("2026-12-18", "close", "2026-12-20")).toBe("以 12/18 的收盤價計算");
    expect(valuationText(undefined, "close", "2026-12-20")).toBe("");
  });
});

describe("performanceSentence", () => {
  const arm = { final_equity: 0, multiple: 10.7187, mwr: 0.3639, max_drawdown: -0.3022, calmar: 1.2, avg_exposure: 0.7 };
  const backtest: BacktestPerformance = {
    span_start: "2019-05-03",
    span_end: "2026-12-22",
    years: 7.64,
    total_in: 100000,
    strategy: arm,
    buy_hold: { ...arm, multiple: 8.9412, max_drawdown: -0.5167 },
    buys: 183,
    sells: 29,
    trail_sells: 28,
    final_cash: 0,
  };

  it("說出本金倍數與最大跌幅", () => {
    expect(performanceSentence(backtest)).toBe(
      "7.6 年，本金變成 10.72 倍；同期買進持有是 8.94 倍。從高點算最多跌過 30.22%，買進持有是 51.67%。",
    );
  });

  it("沒有回撤數字時省略第二句", () => {
    expect(performanceSentence({ ...backtest, strategy: { ...arm, max_drawdown: null } })).not.toContain("跌過");
  });
});

describe("holdingSentence", () => {
  const lot = (stockId: string, buy: number, price: number): UnrealizedGainLoss => ({
    transaction_date: "2026-12-11",
    stock_id: stockId,
    stock_name: stockId,
    transaction_price: buy,
    investment_cost: buy * 100,
    shares: 100,
    todayClosePrice: price,
    now_value: price * 100,
    predict_profit_loss: 0,
    predict_profit_rate: 0,
  });
  const sentence = (rows: UnrealizedGainLoss[], stops: [string, number][] = []) =>
    holdingSentence(groupHoldings(rows), new Map(stops));

  it("一檔：帳面賺賠與離停利線的距離", () => {
    expect(sentence([lot("00830", 64.47, 72.4)], [["00830", 67.53]])).toBe(
      "持有 00830，帳面上賺 12.3%。再跌 6.7% 到 67.53，就會整檔賣出。",
    );
    expect(sentence([lot("00830", 80, 72)])).toBe("持有 00830，帳面上賠 10.0%。");
    expect(sentence([lot("00830", 72, 72)])).toBe("持有 00830，帳面上不賺不賠。");
  });

  it("多檔：說出離停利線最近的是哪一檔", () => {
    const rows = [lot("00631L", 20, 24), lot("00830", 64, 72)];
    expect(sentence(rows, [["00631L", 20.4], ["00830", 67.68]])).toBe(
      "持有 00830、00631L，帳面上賺 14.3%。00830 再跌 6.0% 到 67.68，就會整檔賣出。",
    );
  });

  it("已經跌破停利線、查不到行情、沒有持股", () => {
    expect(sentence([lot("00830", 64, 66)], [["00830", 67.5]])).toContain("已經跌到停利線 67.50，下次開盤還在線下就會整檔賣出。");
    expect(sentence([lot("00830", 64, 0)], [["00830", 67.5]])).toBe("持有 00830，暫時查不到完整的行情。");
    expect(sentence([])).toBe("目前沒有持股，全部是現金。");
  });
});

describe("exitSentence", () => {
  const base = {
    count: 29,
    wins: 13,
    cost: 0,
    profitLoss: 0,
    profitRate: 0,
    averageWin: 62.3,
    averageLoss: -9.14,
    best: null,
    worst: null,
  };

  it("次數與平均賺賠", () => {
    expect(exitSentence(base)).toBe("賣出 29 次，13 次賺錢；賺的平均賺 62.3%，賠的平均賠 9.1%。");
  });

  it("沒有賠過或沒有賣過", () => {
    expect(exitSentence({ ...base, count: 2, wins: 2, averageLoss: null })).toBe("賣出 2 次，2 次賺錢；賺的平均賺 62.3%。");
    expect(exitSentence({ ...base, count: 0, wins: 0 })).toBe("還沒有賣出過。");
  });
});

describe("drawdownSentence", () => {
  it("逐檔說出比近一年最高低多少", () => {
    expect(
      drawdownSentence([
        { stockId: "00631L", price: 24.16, high: 41.89 },
        { stockId: "00830", price: 100.6, high: 100.6 },
      ]),
    ).toBe("和近一年最高的收盤價比，00631L 低 42.3%，00830 就在最高點。");
    expect(drawdownSentence([])).toBe("");
  });
});

describe("quoteSentence", () => {
  it("漲、跌、平盤與最高點", () => {
    const quote = { date: "2026-12-22", price: 72.4, rate: -3.1438, high: 100.6 };
    expect(quoteSentence(quote, "2026-12-22")).toBe("今天收盤 72.40，跌 3.14%；比近一年最高 100.60 低 28.0%。");
    expect(quoteSentence({ ...quote, rate: 0.001 }, "2026-12-23")).toBe("12/22 收盤 72.40，平盤；比近一年最高 100.60 低 28.0%。");
    expect(quoteSentence({ ...quote, price: 100.6, rate: 2 }, "2026-12-22")).toBe("今天收盤 100.60，漲 2.00%；是近一年最高。");
    expect(quoteSentence({ ...quote, rate: null }, "2026-12-22")).toBe("今天收盤 72.40；比近一年最高 100.60 低 28.0%。");
  });
});
