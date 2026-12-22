/** 日期字串（YYYY-MM-DD）的計算與顯示。交易日期沒有時區，一律以 UTC 換算，避免跨時區差一天。 */

const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const TAIPEI_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 日期字串轉 UTC 毫秒；格式不符時為 NaN。 */
export function dateMs(date: string): number {
  return DATE.test(date) ? Date.parse(`${date}T00:00:00Z`) : Number.NaN;
}

/** UTC 毫秒轉日期字串。 */
export function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 兩個日期相差的日曆天數（to − from）；任一格式不符時為 null。 */
export function daysBetween(from: string, to: string): number | null {
  const days = Math.round((dateMs(to) - dateMs(from)) / DAY_MS);
  return Number.isFinite(days) ? days : null;
}

/** 往前或往後移動幾個月；目標月份沒有那一天時取月底（3/31 往前一個月是 2/28，不會跑到 3/3）。 */
export function shiftMonths(date: string, months: number): string {
  const match = DATE.exec(date);
  if (!match) return date;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const lastDay = new Date(Date.UTC(year, month + months + 1, 0)).getUTCDate();
  return fromMs(Date.UTC(year, month + months, Math.min(day, lastDay)));
}

/** 台北時間的今天。 */
export function taipeiToday(now: Date = new Date()): string {
  return TAIPEI_DATE.format(now);
}

/** 縮成 MM/DD；格式不符時原樣回傳。 */
export function shortDate(date: string): string {
  const match = DATE.exec(date);
  return match ? `${match[2]}/${match[3]}` : date;
}

/** 今天以「今天」稱呼，其他日期用 MM/DD（不同年份補上年份）。 */
export function dayLabel(date: string, today: string = taipeiToday()): string {
  if (date === today) return "今天";
  return date.slice(0, 4) === today.slice(0, 4) ? shortDate(date) : date.replaceAll("-", "/");
}
