/** 圖表的時間範圍：以序列最後一天為終點往前算，休市或資料落後時也不會變成空圖。 */

import { shiftMonths } from "./dates";

export type TimeRange = "1m" | "3m" | "6m" | "1y" | "3y" | "all";

export const TIME_RANGES: readonly { value: TimeRange; label: string }[] = [
  { value: "1m", label: "1個月" },
  { value: "3m", label: "3個月" },
  { value: "6m", label: "6個月" },
  { value: "1y", label: "1年" },
  { value: "3y", label: "3年" },
  { value: "all", label: "全部" },
];

const RANGE_MONTHS: Record<Exclude<TimeRange, "all">, number> = { "1m": 1, "3m": 3, "6m": 6, "1y": 12, "3y": 36 };

/** 範圍的起始日；「全部」為空字串（比任何日期都早）。 */
export function rangeStart(lastDate: string, range: TimeRange): string {
  return range === "all" ? "" : shiftMonths(lastDate, -RANGE_MONTHS[range]);
}

/** 取出範圍內的資料（序列須由舊到新）。 */
export function sliceRange<T extends { date: string }>(points: readonly T[], range: TimeRange): T[] {
  if (range === "all" || points.length === 0) return [...points];
  const start = rangeStart(points[points.length - 1].date, range);
  return points.filter((point) => point.date >= start);
}

/** 一年以內的範圍值得向後端要逐日資料；更長的範圍用全期的取樣序列就夠細。 */
export function needsDailyDetail(range: TimeRange): boolean {
  return range !== "all" && range !== "3y";
}
