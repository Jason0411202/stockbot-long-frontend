/** 圖表的數值軸：線性與對數比例尺、整齊的刻度。純函式，不依賴 React。 */

/** 把資料值換成像素位置。 */
export type Scale = (value: number) => number;

export type ScaleKind = "linear" | "log";

export type Domain = readonly [number, number];

/** 線性比例尺；資料沒有寬度時固定落在中間。 */
export function linearScale([d0, d1]: Domain, [r0, r1]: Domain): Scale {
  const span = d1 - d0;
  if (span === 0) return () => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) / span) * (r1 - r0);
}

/** 對數比例尺：每漲一倍的高度相同，用來比較長期的漲跌幅度；範圍必須是正數。 */
export function logScale([d0, d1]: Domain, range: Domain): Scale {
  const linear = linearScale([Math.log(d0), Math.log(d1)], range);
  return (value) => linear(Math.log(value));
}

/** 1、2、2.5、5 × 10ⁿ 之中，不小於 raw 的最小間距。 */
function niceStep(raw: number): number {
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((multiple) => multiple * base >= raw * (1 - 1e-9)) ?? 10;
  return step * base;
}

/** 消除浮點誤差（0.30000000000000004 → 0.3）。 */
const clean = (value: number) => Number(value.toPrecision(12));

/** 刻度間距：讓範圍內大約有 count 條；剛好跳到下一級間距而少於三條時，退回小一級。 */
function tickStep([min, max]: Domain, count: number): number {
  const step = niceStep((max - min) / count);
  const ticks = Math.floor(max / step + 1e-9) - Math.ceil(min / step - 1e-9) + 1;
  return ticks < Math.min(count, 3) ? niceStep(step * 0.45) : step;
}

/** 範圍內的整齊刻度，數量大約為 count。 */
export function linearTicks([min, max]: Domain, count: number): number[] {
  if (!(max > min) || count < 1) return [min];
  const step = tickStep([min, max], count);
  const ticks: number[] = [];
  for (let i = Math.ceil(min / step - 1e-9); i * step <= max + step * 1e-9; i += 1) ticks.push(clean(i * step));
  return ticks;
}

/**
 * 把範圍的兩端延伸到最近的刻度，讓圖的上下緣剛好收在格線上；
 * 只在差距不到半格時才延伸，避免留下一大塊空白。
 */
export function niceDomain([min, max]: Domain, count: number): Domain {
  if (!(max > min) || count < 1) return [min, max];
  const step = tickStep([min, max], count);
  const low = clean(Math.floor(min / step + 1e-9) * step);
  const high = clean(Math.ceil(max / step - 1e-9) * step);
  return [min - low < step / 2 ? low : min, high - max < step / 2 ? high : max];
}

/** 對數軸刻度：優先用 1、2、5 × 10ⁿ，太多時只留 10 的次方；範圍太窄就退回線性刻度。 */
export function logTicks([min, max]: Domain, count: number): number[] {
  if (!(min > 0) || !(max > min)) return [min];
  const all: number[] = [];
  for (let exponent = Math.floor(Math.log10(min)); exponent <= Math.ceil(Math.log10(max)); exponent += 1) {
    for (const multiple of [1, 2, 5]) {
      const value = clean(multiple * 10 ** exponent);
      if (value >= min && value <= max) all.push(value);
    }
  }
  if (all.length < 3) return linearTicks([min, max], count);
  if (all.length <= count + 2) return all;
  const powers = all.filter((value) => Number.isInteger(clean(Math.log10(value))));
  return powers.length >= 2 ? powers : all.filter((_, index) => index % 2 === 0);
}

/** 決定數值軸範圍的條件。 */
export interface DomainOptions {
  kind: ScaleKind;
  /** 一定要包含在範圍內的值（例如 0 基準線、參考線）。 */
  include?: readonly number[];
}

/** 由資料算出數值軸範圍：上下留一點空間；資料全為正（或全為負）時不會因留白而跨過 0。 */
export function valueDomain(values: Iterable<number>, { kind, include = [] }: DomainOptions): Domain | null {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (kind === "log" && value <= 0) continue;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (min > max) return null;
  for (const value of include) {
    if (kind === "log" && value <= 0) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (kind === "log") {
    const pad = max === min ? 1.1 : (max / min) ** 0.05;
    return [min / pad, max * pad];
  }
  const pad = max === min ? Math.abs(max) * 0.1 || 1 : (max - min) * 0.06;
  const low = min >= 0 ? Math.max(0, min - pad) : min - pad;
  const high = max <= 0 ? Math.min(0, max + pad) : max + pad;
  return [low, high];
}
