/** 由收盤價序列算出的行情摘要：單日漲跌、一年區間位置、移動平均。純函式，不依賴 React。 */

import type { StockHistoryPoint } from "./api/types";

/** 和策略定義一致：近一年＝252 個交易日。 */
export const YEAR_SESSIONS = 252;

/** 後端用這個天數表示「有紀錄以來都沒有更低（或更高）的收盤」。 */
const NEVER = 36500;

/** 最後一個交易日和前一個交易日相比。 */
export interface DailyMove {
  amount: number;
  /** 漲跌幅（%）。 */
  rate: number;
}

/** 最後一天的漲跌；資料不足兩天時為 null。 */
export function dailyMove(points: readonly StockHistoryPoint[]): DailyMove | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1].price;
  const previous = points[points.length - 2].price;
  if (!(previous > 0)) return null;
  return { amount: last - previous, rate: ((last - previous) / previous) * 100 };
}

/** 近一年收盤價的區間，以及目前價格在區間裡的位置（0＝最低，1＝最高）。 */
export interface YearRange {
  low: StockHistoryPoint;
  high: StockHistoryPoint;
  position: number;
}

/** 近一年區間；沒有資料時為 null，區間沒有寬度時位置為 1（既是最低也是最高）。 */
export function yearRange(points: readonly StockHistoryPoint[]): YearRange | null {
  const recent = points.slice(-YEAR_SESSIONS);
  if (recent.length === 0) return null;
  let low = recent[0];
  let high = recent[0];
  for (const point of recent) {
    if (point.price < low.price) low = point;
    if (point.price >= high.price) high = point;
  }
  const last = recent[recent.length - 1].price;
  const width = high.price - low.price;
  return { low, high, position: width === 0 ? 1 : (last - low.price) / width };
}

/** 收盤價的簡單移動平均，和原序列等長；前面天數不足的位置為 null。 */
export function movingAverage(points: readonly StockHistoryPoint[], window: number): (number | null)[] {
  let sum = 0;
  return points.map((point, index) => {
    sum += point.price;
    if (index >= window) sum -= points[index - window].price;
    return index >= window - 1 ? sum / window : null;
  });
}

/** 從參數文字（例如「45 天」）讀出天數；讀不到時為 null。 */
export function parseDays(value: string | undefined): number | null {
  const match = /^\s*(\d+)\s*天/.exec(value ?? "");
  const days = match ? Number(match[1]) : 0;
  return days > 0 ? days : null;
}

/** 上一次收盤比現在便宜（或貴）是多久以前；1 代表前一個交易日。 */
export function lastSeenText(days: number): string {
  if (days >= NEVER) return "有紀錄以來沒有";
  if (days <= 1) return "前一個交易日";
  return `${days.toLocaleString("zh-TW")} 個交易日前`;
}
