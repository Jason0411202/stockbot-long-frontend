/** 圖表的時間軸：依範圍長短挑選週、月、季或年的刻度。純函式，不依賴 React。 */

import { dateMs, fromMs } from "../dates";

export interface TimeTick {
  date: string;
  label: string;
}

const DAY_MS = 86_400_000;
/** 可用的月份間隔；都太密時改用每幾年一格。 */
const MONTH_STEPS = [1, 2, 3, 6, 12, 24, 36, 60];

/** 以週為單位的刻度（每 step 週的星期一），用在兩個月以內的範圍。 */
function weekTicks(start: number, end: number, step: number): TimeTick[] {
  const weekday = new Date(start).getUTCDay();
  const ticks: TimeTick[] = [];
  for (let ms = start + ((8 - weekday) % 7) * DAY_MS; ms <= end; ms += step * 7 * DAY_MS) {
    const date = fromMs(ms);
    ticks.push({ date, label: `${date.slice(5, 7)}/${date.slice(8)}` });
  }
  return ticks;
}

/** 以月為單位的刻度（對齊一月），一月標年份、其他月份標「n月」。 */
function monthTicks(start: number, end: number, step: number): TimeTick[] {
  const first = new Date(start);
  const ticks: TimeTick[] = [];
  let index = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth()) / step) * step;
  for (; ; index += step) {
    const ms = Date.UTC(Math.floor(index / 12), index % 12, 1);
    if (ms > end) return ticks;
    if (ms < start) continue;
    const month = (index % 12) + 1;
    ticks.push({ date: fromMs(ms), label: month === 1 ? String(Math.floor(index / 12)) : `${month}月` });
  }
}

/** 起訖日之間的時間刻度，最多 maxTicks 個。 */
export function timeTicks(startDate: string, endDate: string, maxTicks: number): TimeTick[] {
  const start = dateMs(startDate);
  const end = dateMs(endDate);
  if (!(end > start) || maxTicks < 1) return [];

  const days = (end - start) / DAY_MS;
  if (days <= 62) {
    const step = Math.max(1, Math.ceil(days / 7 / maxTicks));
    return weekTicks(start, end, step);
  }
  const months = days / 30.44;
  const step = MONTH_STEPS.find((candidate) => months / candidate <= maxTicks) ?? MONTH_STEPS[MONTH_STEPS.length - 1];
  return monthTicks(start, end, step);
}
