/** 股價圖上的買賣標記：把每筆委託對到圖上的日期，並依金額決定大小。純函式，不依賴 React。 */

import type { Trade } from "./trades";

/** 圖上的一個買賣標記；size 為三角形邊長（像素）。 */
export interface TradeMarker {
  index: number;
  value: number;
  side: "buy" | "sell";
  size: number;
  /** 買進後已經賣掉的批次畫成空心，還持有的畫成實心。 */
  hollow: boolean;
}

const MIN_SIZE = 7;
const MAX_SIZE = 17;

/**
 * 產生標記。三角形的面積和金額成正比；日期不在圖上的交易（例如開盤剛成交、還沒有收盤價）略過。
 * openDates 為目前仍持有的買進日。
 */
export function tradeMarkers(
  dates: readonly string[],
  trades: readonly Trade[],
  openDates: ReadonlySet<string>,
): TradeMarker[] {
  const indexOf = new Map(dates.map((date, index) => [date, index]));
  const shown = trades.filter((trade) => indexOf.has(trade.date));
  const largest = Math.max(0, ...shown.map((trade) => trade.amount));
  return shown.map((trade) => ({
    index: indexOf.get(trade.date) as number,
    value: trade.price,
    side: trade.side,
    size: MIN_SIZE + (MAX_SIZE - MIN_SIZE) * (largest > 0 ? Math.sqrt(Math.max(trade.amount, 0) / largest) : 0),
    hollow: trade.side === "buy" && !openDates.has(trade.date),
  }));
}
