/** 把資料寫成一兩句話：首頁與各頁開頭用來一眼說明現況。純函式，不依賴 React。 */

import type { StrategyMonitor, StrategyMonitorStock } from "./api/strategy-types";
import type { BacktestPerformance } from "./api/types";
import { dayLabel } from "./dates";
import { formatMultiple, formatNumber, formatPercentPlain, formatRatioPercent, formatShares } from "./format";
import { holdingTotals, type Holding } from "./holdings";
import type { ExitStats } from "./trades";

const COUNT_WORDS = ["", "一", "兩", "三", "四", "五", "六", "七", "八", "九", "十"];

/** 檔數的中文說法（2 → 兩檔）；超過十檔用數字。 */
function stockCount(count: number): string {
  return `${COUNT_WORDS[count] ?? `${count} `}檔`;
}

/** 當天的買賣：沒有委託時說沒有買賣，否則逐筆列出。 */
function tradingSentence(snapshot: StrategyMonitor, today: string): string {
  const day = dayLabel(snapshot.decision_date, today);
  const orders = snapshot.stocks.flatMap((stock) => (stock.order ? [{ id: stock.stock_id, ...stock.order }] : []));
  // 「今天」和中文之間不留空白，數字日期後面要留。
  const lead = day === "今天" ? day : `${day} `;
  if (orders.length === 0) return `${lead}沒有買賣。`;
  const text = orders.map(
    (order) => `${order.side === "buy" ? "買進" : "賣出"} ${order.id} ${formatShares(order.shares)} 股`,
  );
  return `${lead}${text.join("、")}。`;
}

/** 各檔的多空：方向一致時合起來說，不一致時逐檔列出；無法評估的股票不列入。 */
function regimeClause(stocks: readonly StrategyMonitorStock[]): string {
  const evaluated = stocks.filter((stock) => stock.status === "evaluated");
  if (evaluated.length === 0) return "";
  const word = (bull: boolean) => (bull ? "多頭" : "空頭");
  const same = evaluated.every((stock) => stock.bull === evaluated[0].bull);
  if (same && evaluated.length > 1) return `${stockCount(evaluated.length)}都是${word(evaluated[0].bull)}`;
  return evaluated.map((stock) => `${stock.stock_id} ${word(stock.bull)}`).join("、");
}

/** 目前部位所需的資料；ratio 為百分比。 */
export interface PositionSummary {
  heldIds: readonly string[];
  cashRatio: number | null;
}

/** 持股與現金：沒有持股時只說全部是現金。 */
function positionClause({ heldIds, cashRatio }: PositionSummary, trackedCount: number): string {
  if (heldIds.length === 0) return "目前沒有持股，全部是現金";
  const held = heldIds.length === trackedCount && heldIds.length > 1 ? `${stockCount(heldIds.length)}都有持股` : `持有 ${heldIds.join("、")}`;
  return cashRatio === null ? held : `${held}，現金占 ${formatPercentPlain(cashRatio, 0)}`;
}

/**
 * 首頁開頭的現況：第一句是最近一個決策日的買賣，第二句是多空與部位。
 * 例：「今天沒有買賣。兩檔都是空頭，持有 00830，現金占 86%。」
 */
export function statusSentences(
  snapshot: StrategyMonitor,
  position: PositionSummary | null,
  today: string,
): { trading: string; standing: string } {
  const clauses = [
    regimeClause(snapshot.stocks),
    position ? positionClause(position, snapshot.stocks.length) : "",
  ].filter(Boolean);
  return {
    trading: tradingSentence(snapshot, today),
    standing: clauses.length > 0 ? `${clauses.join("，")}。` : "",
  };
}

/** 估值依據：平常是收盤價；開盤成交後、收盤資料入庫前，用開盤成交價估算。 */
export function valuationText(date: string | undefined, basis: string | undefined, today: string): string {
  if (!date) return "";
  const day = dayLabel(date, today);
  return `以${day === "今天" ? "今天" : ` ${day} `}的${basis === "opening_fill" ? "開盤成交價" : "收盤價"}計算`;
}

/** 績效頁開頭：本金變成幾倍、對照買進持有，以及最大跌幅的差距。 */
export function performanceSentence(backtest: BacktestPerformance): string {
  const { strategy, buy_hold: benchmark, years } = backtest;
  const parts = [
    `${formatNumber(years, 1)} 年，本金變成 ${formatMultiple(strategy.multiple)}；同期買進持有是 ${formatMultiple(benchmark.multiple)}。`,
  ];
  if (strategy.max_drawdown !== null && benchmark.max_drawdown !== null) {
    parts.push(
      `從高點算最多跌過 ${formatRatioPercent(Math.abs(strategy.max_drawdown))}，買進持有是 ${formatRatioPercent(Math.abs(benchmark.max_drawdown))}。`,
    );
  }
  return parts.join("");
}

/** 帳面損益的說法：賺 12.3%、賠 4.5%、不賺不賠。 */
function profitPhrase(rate: number): string {
  const text = formatPercentPlain(Math.abs(rate));
  if (!/[1-9]/.test(text)) return "不賺不賠";
  return `${rate > 0 ? "賺" : "賠"} ${text}`;
}

/**
 * 未實現頁開頭：持有什麼、帳面賺賠，以及離停利最近的一檔還差多少。
 * stops 為各檔的停利線；查不到時不提停利。
 */
export function holdingSentence(holdings: readonly Holding[], stops: ReadonlyMap<string, number>): string {
  if (holdings.length === 0) return "目前沒有持股，全部是現金。";
  const { profitRate } = holdingTotals(holdings);
  const held = `持有 ${holdings.map((holding) => holding.stockId).join("、")}`;
  const parts = [profitRate === null ? `${held}，暫時查不到完整的行情。` : `${held}，帳面上${profitPhrase(profitRate)}。`];

  const nearest = holdings
    .flatMap((holding) => {
      const stop = stops.get(holding.stockId);
      return stop === undefined || holding.price === null ? [] : [{ holding, stop, drop: 1 - stop / holding.price }];
    })
    .sort((a, b) => a.drop - b.drop)[0];
  if (nearest) {
    const { holding, stop, drop } = nearest;
    const name = holdings.length > 1 ? `${holding.stockId} ` : "";
    parts.push(
      drop > 0
        ? `${name}再跌 ${formatPercentPlain(drop * 100)} 到 ${formatNumber(stop)}，就會整檔賣出。`
        : `${name}已經跌到停利線 ${formatNumber(stop)}，下次開盤還在線下就會整檔賣出。`,
    );
  }
  return parts.join("");
}

/** 已實現頁開頭：出場次數與賺賠次數。 */
export function exitSentence(stats: ExitStats): string {
  if (stats.count === 0) return "還沒有賣出過。";
  const ratio = (value: number | null) => (value === null ? null : formatPercentPlain(Math.abs(value)));
  const win = ratio(stats.averageWin);
  const loss = ratio(stats.averageLoss);
  const averages = [win ? `賺的平均賺 ${win}` : "", loss ? `賠的平均賠 ${loss}` : ""].filter(Boolean).join("，");
  return `賣出 ${stats.count} 次，${stats.wins} 次賺錢${averages ? `；${averages}` : ""}。`;
}

/** 追蹤標的頁開頭：各檔比近一年最高低多少；跌得越深，策略試單的比例越高。 */
export function drawdownSentence(stocks: readonly { stockId: string; price: number; high: number }[]): string {
  if (stocks.length === 0) return "";
  const parts = stocks.map(({ stockId, price, high }) =>
    price >= high ? `${stockId} 就在最高點` : `${stockId} 低 ${formatPercentPlain((1 - price / high) * 100)}`,
  );
  return `和近一年最高的收盤價比，${parts.join("，")}。`;
}

/** 個股頁開頭：最近一天的收盤與漲跌，以及離近一年最高多遠。 */
export function quoteSentence(
  quote: { date: string; price: number; rate: number | null; high: number },
  today: string,
): string {
  const day = dayLabel(quote.date, today);
  const lead = `${day}${day === "今天" ? "" : " "}收盤 ${formatNumber(quote.price)}`;
  const text = quote.rate === null ? "" : formatPercentPlain(Math.abs(quote.rate), 2);
  const move = quote.rate === null ? "" : /[1-9]/.test(text) ? `，${quote.rate > 0 ? "漲" : "跌"} ${text}` : "，平盤";
  const gap = quote.price >= quote.high ? "是近一年最高" : `比近一年最高 ${formatNumber(quote.high)} 低 ${formatPercentPlain((1 - quote.price / quote.high) * 100)}`;
  return `${lead}${move}；${gap}。`;
}
