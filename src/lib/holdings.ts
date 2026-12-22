/** 持股：把後端的買進批次依股票合併成部位（均價、現值、損益）。純函式，不依賴 React。 */

import type { UnrealizedGainLoss } from "./api/types";

/** 一檔股票目前的部位。 */
export interface Holding {
  stockId: string;
  stockName: string;
  shares: number;
  cost: number;
  averageCost: number;
  /** 估值價；後端查不到行情（回 0）時為 null，現值與損益也跟著是 null。 */
  price: number | null;
  value: number | null;
  profitLoss: number | null;
  /** 報酬率（%）。 */
  profitRate: number | null;
  priceDate?: string;
  priceBasis?: UnrealizedGainLoss["price_basis"];
  /** 買進批次，由早到晚。 */
  lots: UnrealizedGainLoss[];
}

/** 全部持股的合計；有任何一檔查不到行情時，現值與損益都是 null（不拿不完整的數字充數）。 */
export interface HoldingTotals {
  cost: number;
  value: number | null;
  profitLoss: number | null;
  /** 報酬率（%）。 */
  profitRate: number | null;
}

/** 加總各檔持股。 */
export function holdingTotals(holdings: readonly Holding[]): HoldingTotals {
  const cost = holdings.reduce((total, holding) => total + holding.cost, 0);
  const value = holdings.some((holding) => holding.value === null)
    ? null
    : holdings.reduce((total, holding) => total + (holding.value ?? 0), 0);
  const profitLoss = value === null ? null : value - cost;
  return { cost, value, profitLoss, profitRate: profitLoss === null || cost === 0 ? null : (profitLoss / cost) * 100 };
}

/** 依股票合併買進批次；部位大的排前面。 */
export function groupHoldings(rows: readonly UnrealizedGainLoss[]): Holding[] {
  const groups = new Map<string, UnrealizedGainLoss[]>();
  for (const row of rows) {
    const lots = groups.get(row.stock_id);
    if (lots) lots.push(row);
    else groups.set(row.stock_id, [row]);
  }

  const holdings = [...groups.values()].map((group): Holding => {
    const lots = [...group].sort((a, b) => a.transaction_date.localeCompare(b.transaction_date));
    const first = lots[0];
    const shares = lots.reduce((total, lot) => total + lot.shares, 0);
    const cost = lots.reduce((total, lot) => total + lot.investment_cost, 0);
    const priced = lots.every((lot) => lot.todayClosePrice > 0);
    const value = priced ? lots.reduce((total, lot) => total + lot.now_value, 0) : null;
    const profitLoss = value === null ? null : value - cost;
    return {
      stockId: first.stock_id,
      stockName: first.stock_name,
      shares,
      cost,
      averageCost: shares === 0 ? 0 : cost / shares,
      price: priced ? first.todayClosePrice : null,
      value,
      profitLoss,
      profitRate: profitLoss === null || cost === 0 ? null : (profitLoss / cost) * 100,
      priceDate: first.price_date,
      priceBasis: first.price_basis,
      lots,
    };
  });
  return holdings.sort((a, b) => (b.value ?? b.cost) - (a.value ?? a.cost) || a.stockId.localeCompare(b.stockId));
}
