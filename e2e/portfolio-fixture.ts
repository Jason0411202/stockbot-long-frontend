/**
 * 策略監控以外各頁的 mock 資料：持股、賣出紀錄、追蹤標的、股價與績效走勢。
 * 和 strategy-fixture.ts 是同一個帳戶在同一天（2026-11-20）的狀態：持有 5,860 股 00631L，00830 當天停利出場。
 * 股價與績效由幾個轉折點內插成逐日序列，買賣價落在走勢上，數字可以互相核對。
 * 同時供 Playwright e2e、單元測試與本機 mock 後端（scripts/mock-backend.mjs）使用。
 */

import type {
  AnnualReturn,
  ArmMetrics,
  PerformanceHistoryPoint,
  PerformanceSummary,
  RealizedGainLoss,
  StockHistoryPoint,
  StockStatistic,
  UnrealizedGainLoss,
} from "../src/lib/api/types";

/** 資料的第一天與最後一天；最後一天和策略監控的最新決策日相同。 */
export const FIRST_DAY = "2019-04-15";
export const LAST_DAY = "2026-11-20";

const PRINCIPAL = 100_000;
const NAMES: Record<string, string> = { "00631L": "元大台灣50正2", "00830": "國泰費城半導體" };

type Anchor = readonly [date: string, value: number];

const PRICE_ANCHORS: Record<string, readonly Anchor[]> = {
  "00631L": [
    [FIRST_DAY, 8.1], ["2020-03-19", 5.2], ["2021-05-10", 17], ["2022-01-04", 40.5], ["2022-04-21", 34], ["2022-10-25", 16.2],
    ["2024-07-11", 58], ["2024-08-05", 44.6], ["2025-04-09", 38], ["2025-08-14", 50.2], ["2026-02-10", 104], ["2026-03-03", 88.4],
    ["2026-04-15", 84], ["2026-06-24", 107.66], ["2026-08-20", 97], ["2026-09-28", 99.9], ["2026-11-09", 104], [LAST_DAY, 105.4],
  ],
  "00830": [
    [FIRST_DAY, 9], ["2020-03-12", 12], ["2021-12-27", 19], ["2022-10-14", 10.5], ["2024-07-10", 21], ["2025-04-08", 13.2],
    ["2025-10-27", 18.6], ["2026-06-24", 24.6], ["2026-08-19", 21.2], ["2026-10-06", 22.3], ["2026-10-14", 21.5], ["2026-11-19", 22.5], [LAST_DAY, 20.35],
  ],
};

/** 資產相對本金的倍數。 */
const STRATEGY_ANCHORS: readonly Anchor[] = [
  [FIRST_DAY, 1], ["2020-02-14", 1.3], ["2020-03-23", 1.12], ["2021-12-27", 2.9], ["2022-10-25", 2.1], ["2024-07-11", 5.2],
  ["2024-09-06", 4.3], ["2025-04-09", 4.2], ["2026-06-24", 13.4], ["2026-08-20", 11.2], [LAST_DAY, 10.7458025],
];
const BENCHMARK_ANCHORS: readonly Anchor[] = [
  [FIRST_DAY, 1], ["2020-02-14", 1.35], ["2020-03-23", 0.85], ["2021-12-27", 3.1], ["2022-10-25", 1.6], ["2024-07-11", 5.6],
  ["2024-09-06", 4.4], ["2025-04-09", 2.9], ["2026-06-24", 13.9], ["2026-08-20", 10.6], [LAST_DAY, 9.02],
];
/** 持股占總資產的比例（%）。 */
const HOLDING_ANCHORS: readonly Anchor[] = [
  [FIRST_DAY, 15], ["2020-02-14", 100], ["2020-03-23", 0], ["2021-01-04", 98], ["2021-12-27", 100], ["2022-04-21", 0], ["2023-06-01", 100],
  ["2024-07-11", 100], ["2024-08-05", 12], ["2025-08-14", 96], ["2026-02-10", 100], ["2026-03-03", 20], ["2026-06-24", 97], ["2026-08-19", 40], [LAST_DAY, 57.478],
];

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

/** 全部交易日（週一到週五，不扣假日）。 */
const SESSIONS: readonly string[] = (() => {
  const dates: string[] = [];
  for (let ms = day(FIRST_DAY); ms <= day(LAST_DAY); ms += 86_400_000) {
    const date = new Date(ms);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
})();

/** 兩個轉折點之間直線內插，再加上在轉折點歸零的小幅波動（固定公式，每次產生的資料都一樣）。 */
function interpolate(anchors: readonly Anchor[], date: string, index: number, wiggle: number): number {
  const at = anchors.findIndex(([anchor]) => anchor >= date);
  if (at <= 0) return anchors[Math.max(at, 0)][1];
  const [from, start] = anchors[at - 1];
  const [to, end] = anchors[at];
  const t = (day(date) - day(from)) / (day(to) - day(from));
  return (start + (end - start) * t) * (1 + wiggle * Math.sin(index * 1.7) * Math.sin(Math.PI * t));
}

/** 單一股票的收盤價，由舊到新；沒有追蹤的代號回空清單。 */
export function makeStockHistory(stockId: string): StockHistoryPoint[] {
  const anchors = PRICE_ANCHORS[stockId];
  if (!anchors) return [];
  return SESSIONS.map((date, index) => ({ date, price: round(interpolate(anchors, date, index, 0.012)) }));
}

/** 往回找第一個更低（或更高）的收盤要幾個交易日；都沒有時後端回 36500。 */
function sessionsSince(prices: readonly number[], matches: (price: number, last: number) => boolean): number {
  const last = prices[prices.length - 1];
  for (let back = 1; back < prices.length; back += 1) if (matches(prices[prices.length - 1 - back], last)) return back;
  return 36_500;
}

/** 追蹤標的清單。 */
export function makeStatistics(): StockStatistic[] {
  return Object.keys(PRICE_ANCHORS).map((stockId) => {
    const prices = makeStockHistory(stockId).map((point) => point.price);
    return {
      stock_id: stockId,
      stock_name: NAMES[stockId],
      today_price: prices[prices.length - 1],
      lower_point_days: sessionsSince(prices, (price, last) => price < last),
      upper_point_days: sessionsSince(prices, (price, last) => price > last),
    };
  });
}

/** 目前持有的買進批次（合計 5,860 股，和策略監控的狀態表一致）。 */
export function makeUnrealized(): UnrealizedGainLoss[] {
  const price = 105.4;
  const lots: [date: string, price: number, shares: number][] = [
    ["2026-11-09", 103.8, 1238], ["2026-10-26", 103, 1552], ["2026-10-12", 101.2, 1570], ["2026-09-28", 99.9, 1500],
  ];
  return lots.map(([date, cost, shares]) => ({
    price_date: LAST_DAY,
    price_basis: "close",
    transaction_date: date,
    stock_id: "00631L",
    stock_name: NAMES["00631L"],
    transaction_price: cost,
    investment_cost: round(cost * shares),
    shares,
    todayClosePrice: price,
    now_value: round(price * shares),
    predict_profit_loss: round((price - cost) * shares),
    predict_profit_rate: round((price / cost - 1) * 100),
  }));
}

/** 已經賣出的批次：7 次出場，4 次賺錢；合計加上未實現剛好是總損益。 */
export function makeRealized(): RealizedGainLoss[] {
  const lots: [stockId: string, buyDate: string, sellDate: string, buy: number, sell: number, shares: number][] = [
    ["00830", "2026-10-14", LAST_DAY, 21.4, 20.35, 1197],
    ["00830", "2026-09-22", LAST_DAY, 21.9, 20.35, 1250],
    ["00830", "2026-07-08", "2026-08-19", 23.1, 21.2, 3000],
    ["00631L", "2025-05-06", "2026-03-03", 42.5, 88.4, 6000],
    ["00631L", "2025-08-14", "2026-03-03", 50.2, 88.4, 4000],
    ["00830", "2025-05-20", "2025-10-27", 14.2, 18.6, 1800],
    ["00631L", "2023-01-09", "2024-08-05", 18.3, 44.6, 9000],
    ["00631L", "2020-12-01", "2022-04-21", 9.8, 34, 12000],
    ["00830", "2020-02-24", "2020-03-12", 12.59, 12, 500],
  ];
  return lots.map(([stockId, buyDate, sellDate, buy, sell, shares]) => ({
    buy_date: buyDate,
    sell_date: sellDate,
    stock_id: stockId,
    stock_name: NAMES[stockId],
    purchase_price: buy,
    sell_price: sell,
    investment_cost: round(buy * shares),
    revenue: round(sell * shares),
    profit_loss: round((sell - buy) * shares),
    profit_rate: round((sell / buy - 1) * 100),
    shares,
  }));
}

/** 逐日績效（全部交易日）；帳本與策略回測的結果相同。 */
const PERFORMANCE: readonly PerformanceHistoryPoint[] = (() => {
  let strategyPeak = 0;
  let benchmarkPeak = 0;
  let worst = 0;
  return SESSIONS.map((date, index): PerformanceHistoryPoint => {
    const strategy = interpolate(STRATEGY_ANCHORS, date, index, 0.01);
    const benchmark = interpolate(BENCHMARK_ANCHORS, date, index, 0.018);
    const holding = Math.min(100, Math.max(0, interpolate(HOLDING_ANCHORS, date, index, 0)));
    strategyPeak = Math.max(strategyPeak, strategy);
    benchmarkPeak = Math.max(benchmarkPeak, benchmark);
    const drawdown = (strategy / strategyPeak - 1) * 100;
    worst = Math.min(worst, drawdown);
    const years = (day(date) - day(FIRST_DAY)) / 86_400_000 / 365;
    const cagr = years < 0.25 ? null : round((strategy ** (1 / years) - 1) * 100, 4);
    const equity = round(strategy * PRINCIPAL);
    const held = round((equity * holding) / 100);
    const unrealized = round(held * 0.0333);
    return {
      date,
      invested: PRINCIPAL,
      strat_equity: equity,
      bh_equity: round(benchmark * PRINCIPAL),
      strat_multiple: round(strategy, 4),
      bh_multiple: round(benchmark, 4),
      strat_return_rate: round((strategy - 1) * 100, 4),
      bh_return_rate: round((benchmark - 1) * 100, 4),
      strat_drawdown: round(drawdown, 4),
      bh_drawdown: round((benchmark / benchmarkPeak - 1) * 100, 4),
      strat_cagr: cagr,
      cash: round(equity - held),
      holding_value: held,
      total_equity: equity,
      holding_ratio: round(holding, 4),
      cash_ratio: round(100 - holding, 4),
      total_pnl: round(equity - PRINCIPAL),
      total_return_rate: round((strategy - 1) * 100, 4),
      multiple: round(strategy, 4),
      realized_pnl: round(equity - PRINCIPAL - unrealized),
      unrealized_pnl: unrealized,
      cagr,
      max_drawdown: round(worst, 4),
    };
  });
})();

/** 績效走勢：和後端一樣，全期取樣（約每週一筆），帶 from 時回那天之後的逐日資料。 */
export function makePerformanceHistory(from = ""): PerformanceHistoryPoint[] {
  if (from) return PERFORMANCE.filter((point) => point.date >= from).map((point) => ({ ...point }));
  const last = PERFORMANCE.length - 1;
  return PERFORMANCE.filter((_, index) => (last - index) % 5 === 0).map((point) => ({ ...point }));
}

/** 逐年報酬：每年最後一個交易日相對前一年最後一個交易日。 */
function annualReturns(): AnnualReturn[] {
  const ends = new Map(PERFORMANCE.map((point) => [Number(point.date.slice(0, 4)), point]));
  let previous = { strat_equity: PRINCIPAL, bh_equity: PRINCIPAL };
  return [...ends].map(([year, point]) => {
    const row = { year, strategy: point.strat_equity / previous.strat_equity - 1, buy_hold: point.bh_equity / previous.bh_equity - 1 };
    previous = point;
    return row;
  });
}

/** 一條權益曲線的全期指標。 */
function arm(multiple: number, drawdown: number, exposure: number, years: number): ArmMetrics {
  const rate = multiple ** (1 / years) - 1;
  return {
    final_equity: round(multiple * PRINCIPAL),
    multiple,
    mwr: rate,
    max_drawdown: drawdown / 100,
    calmar: rate / Math.abs(drawdown / 100),
    avg_exposure: exposure,
  };
}

/** 績效摘要：資產與策略監控的帳戶總覽相同（現金 456,936.25 ＋ 持股 617,644）。 */
export function makePerformanceSummary(): PerformanceSummary {
  const last = PERFORMANCE[PERFORMANCE.length - 1];
  const years = round((day(LAST_DAY) - day(FIRST_DAY)) / 86_400_000 / 365);
  const worst = (pick: (point: PerformanceHistoryPoint) => number | null) => Math.min(...PERFORMANCE.map((point) => pick(point) ?? 0));
  const unrealized = makeUnrealized().reduce((total, lot) => total + lot.predict_profit_loss, 0);
  const realized = makeRealized().reduce((total, lot) => total + lot.profit_loss, 0);
  return {
    valuation_date: LAST_DAY,
    valuation_basis: "close",
    initial_cash: PRINCIPAL,
    monthly_contribution: 0,
    total_contributed: 0,
    total_invested: PRINCIPAL,
    current_cash: 456_936.25,
    holding_value: 617_644,
    total_equity: 1_074_580.25,
    holding_ratio: 57.478,
    cash_ratio: 42.522,
    realized_pnl: round(realized),
    unrealized_pnl: round(unrealized),
    total_pnl: 974_580.25,
    total_return_rate: 974.58025,
    day_change: { date: LAST_DAY, from_date: "2026-11-19", amount: -4_675.5, rate: -0.4332 },
    backtest: {
      span_start: FIRST_DAY,
      span_end: LAST_DAY,
      years,
      total_in: PRINCIPAL,
      strategy: arm(last.strat_multiple ?? 0, worst((point) => point.strat_drawdown), 0.708, years),
      buy_hold: arm(last.bh_multiple ?? 0, worst((point) => point.bh_drawdown), 1, years),
      buys: 142,
      sells: 7,
      trail_sells: 6,
      final_cash: 456_936.25,
      annual_returns: annualReturns(),
    },
  };
}
