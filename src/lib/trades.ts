/**
 * 交易紀錄：後端只提供「買進批次」（未實現）與「批次配對後的賣出」（已實現）兩份表，
 * 這裡還原成一筆筆的買進與賣出，並從決策清單查出每一筆是哪條規則觸發的。純函式，不依賴 React。
 */

import type { StrategyHistoryEntry } from "./api/strategy-types";
import type { RealizedGainLoss, UnrealizedGainLoss } from "./api/types";
import { daysBetween } from "./dates";

export type Side = "buy" | "sell";

/** 一筆委託：同一天、同一檔、同一方向只會有一筆。 */
export interface Trade {
  date: string;
  stockId: string;
  stockName: string;
  side: Side;
  shares: number;
  price: number;
  amount: number;
  /** 觸發的規則代號；決策清單沒有涵蓋到那一天時為 undefined。 */
  rule?: string;
  /** 只有賣出才有：這次賣出結算的損益與報酬率（%）。 */
  profitLoss?: number;
  profitRate?: number;
}

/** 一次出場：同一天賣出同一檔的所有批次，合起來是一個結果。 */
export interface Exit {
  id: string;
  date: string;
  stockId: string;
  stockName: string;
  shares: number;
  cost: number;
  revenue: number;
  profitLoss: number;
  /** 報酬率（%）；成本為 0 時為 0。 */
  profitRate: number;
  averageCost: number;
  sellPrice: number;
  /** 這次賣掉的批次中最早的買進日。 */
  firstBuyDate: string;
  /** 從最早買進到賣出的日曆天數。 */
  holdingDays: number;
  /** 組成這次出場的買進批次，由早到晚。 */
  lots: RealizedGainLoss[];
  rule?: string;
}

const RULE_LABELS: Readonly<Record<string, string>> = {
  "buy.bull.regular": "多頭一般買進",
  "buy.bear.regular": "空頭一般買進",
  "buy.bear.probe": "空頭試單",
  "sell.stop": "停利出場",
  "sell.trim": "轉空頭減碼",
};

/** 規則代號的白話名稱；不認得的代號（後端新增規則）退回買進／賣出。 */
export function ruleLabel(rule: string | undefined, side: Side): string {
  return (rule && RULE_LABELS[rule]) || (side === "buy" ? "買進" : "賣出");
}

const keyOf = (date: string, stockId: string) => `${date}|${stockId}`;

/** 查出某天、某檔、某方向的委託是哪條規則觸發的；決策清單沒有涵蓋時為 undefined。 */
export type RuleLookup = (date: string, stockId: string, side: Side) => string | undefined;

/** 由決策清單建立規則查詢。 */
export function ruleLookup(entries: readonly StrategyHistoryEntry[] = []): RuleLookup {
  const rules = new Map<string, string>();
  for (const entry of entries) {
    for (const action of entry.actions ?? []) {
      rules.set(`${keyOf(entry.decision_date, action.stock_id)}|${action.side}`, action.rule);
    }
  }
  return (date, stockId, side) => rules.get(`${keyOf(date, stockId)}|${side}`);
}

/** 依鍵加總買進批次：同一筆買進後來分幾次賣掉，會散在多列裡。 */
function collectBuys(
  unrealized: readonly UnrealizedGainLoss[],
  realized: readonly RealizedGainLoss[],
): Trade[] {
  const buys = new Map<string, Trade>();
  const add = (date: string, stockId: string, stockName: string, shares: number, amount: number) => {
    const key = keyOf(date, stockId);
    const trade = buys.get(key) ?? { date, stockId, stockName, side: "buy" as const, shares: 0, price: 0, amount: 0 };
    trade.shares += shares;
    trade.amount += amount;
    buys.set(key, trade);
  };
  for (const row of unrealized) add(row.transaction_date, row.stock_id, row.stock_name, row.shares, row.investment_cost);
  for (const row of realized) add(row.buy_date, row.stock_id, row.stock_name, row.shares, row.investment_cost);
  return [...buys.values()].map((trade) => ({ ...trade, price: trade.shares > 0 ? trade.amount / trade.shares : 0 }));
}

/** 把已實現的批次合併成一次次出場，由新到舊；同一天有多檔時依代號排序。 */
export function groupExits(
  realized: readonly RealizedGainLoss[],
  entries: readonly StrategyHistoryEntry[] = [],
): Exit[] {
  const ruleOf = ruleLookup(entries);
  const groups = new Map<string, RealizedGainLoss[]>();
  for (const row of realized) {
    const key = keyOf(row.sell_date, row.stock_id);
    const lots = groups.get(key);
    if (lots) lots.push(row);
    else groups.set(key, [row]);
  }

  const exits = [...groups.entries()].map(([id, rows]): Exit => {
    const lots = [...rows].sort((a, b) => a.buy_date.localeCompare(b.buy_date));
    const sum = (pick: (row: RealizedGainLoss) => number) => lots.reduce((total, row) => total + pick(row), 0);
    const shares = sum((row) => row.shares);
    const cost = sum((row) => row.investment_cost);
    const revenue = sum((row) => row.revenue);
    const profitLoss = sum((row) => row.profit_loss);
    const { sell_date: date, stock_id: stockId, stock_name: stockName } = lots[0];
    return {
      id,
      date,
      stockId,
      stockName,
      shares,
      cost,
      revenue,
      profitLoss,
      profitRate: cost === 0 ? 0 : (profitLoss / cost) * 100,
      averageCost: shares === 0 ? 0 : cost / shares,
      sellPrice: shares === 0 ? 0 : revenue / shares,
      firstBuyDate: lots[0].buy_date,
      holdingDays: daysBetween(lots[0].buy_date, date) ?? 0,
      lots,
      rule: ruleOf(date, stockId, "sell"),
    };
  });
  return exits.sort((a, b) => b.date.localeCompare(a.date) || a.stockId.localeCompare(b.stockId));
}

/** 全部買賣，由新到舊；同一天先賣後買，和系統執行的順序一致。 */
export function collectTrades(
  unrealized: readonly UnrealizedGainLoss[],
  realized: readonly RealizedGainLoss[],
  entries: readonly StrategyHistoryEntry[] = [],
): Trade[] {
  const ruleOf = ruleLookup(entries);
  const buys = collectBuys(unrealized, realized).map((trade) => ({
    ...trade,
    rule: ruleOf(trade.date, trade.stockId, "buy"),
  }));
  const sells = groupExits(realized, entries).map(
    (exit): Trade => ({
      date: exit.date,
      stockId: exit.stockId,
      stockName: exit.stockName,
      side: "sell",
      shares: exit.shares,
      price: exit.sellPrice,
      amount: exit.revenue,
      rule: exit.rule,
      profitLoss: exit.profitLoss,
      profitRate: exit.profitRate,
    }),
  );
  // 由新到舊排列，所以同一天裡後執行的買進排在賣出前面。
  return [...buys, ...sells].sort(
    (a, b) => b.date.localeCompare(a.date) || a.side.localeCompare(b.side) || a.stockId.localeCompare(b.stockId),
  );
}

/** 出場成績：合計損益、次數、賺錢次數，以及賺的平均與賠的平均（報酬率 %，沒有該類時為 null）。 */
export interface ExitStats {
  count: number;
  wins: number;
  cost: number;
  profitLoss: number;
  /** 合計損益占合計成本的百分比；成本為 0 時為 0。 */
  profitRate: number;
  averageWin: number | null;
  averageLoss: number | null;
  best: Exit | null;
  worst: Exit | null;
}

/** 統計一組出場；損益為 0 的出場不算賺也不算賠。 */
export function exitStats(exits: readonly Exit[]): ExitStats {
  const wins = exits.filter((exit) => exit.profitLoss > 0);
  const losses = exits.filter((exit) => exit.profitLoss < 0);
  const mean = (rows: readonly Exit[]) =>
    rows.length === 0 ? null : rows.reduce((total, exit) => total + exit.profitRate, 0) / rows.length;
  const extreme = (pick: (a: Exit, b: Exit) => Exit) => (exits.length === 0 ? null : exits.reduce(pick));
  const cost = exits.reduce((total, exit) => total + exit.cost, 0);
  const profitLoss = exits.reduce((total, exit) => total + exit.profitLoss, 0);
  return {
    count: exits.length,
    wins: wins.length,
    cost,
    profitLoss,
    profitRate: cost === 0 ? 0 : (profitLoss / cost) * 100,
    averageWin: mean(wins),
    averageLoss: mean(losses),
    best: extreme((a, b) => (b.profitLoss > a.profitLoss ? b : a)),
    worst: extreme((a, b) => (b.profitLoss < a.profitLoss ? b : a)),
  };
}
