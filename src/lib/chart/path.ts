/** 圖表的線條路徑與游標定位。純函式，不依賴 React。 */

const round = (value: number) => Math.round(value * 10) / 10;

/** 把資料點連成 SVG 路徑；null 會讓線斷開，只有一個點的片段畫成短橫線以免看不見。 */
export function linePath(xs: readonly number[], ys: readonly (number | null)[]): string {
  let path = "";
  let length = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const y = ys[i];
    if (y === null) {
      if (length === 1) path += "h0.1";
      length = 0;
      continue;
    }
    path += `${length === 0 ? "M" : "L"}${round(xs[i])},${round(y)}`;
    length += 1;
  }
  return length === 1 ? `${path}h0.1` : path;
}

/** 線和基準線之間的填色區塊；每一段連續的資料各自封閉。 */
export function areaPath(xs: readonly number[], ys: readonly (number | null)[], baseline: number): string {
  let path = "";
  let start = -1;
  const close = (end: number) => {
    if (start === -1) return;
    path += `L${round(xs[end])},${round(baseline)}L${round(xs[start])},${round(baseline)}Z`;
    start = -1;
  };
  for (let i = 0; i < xs.length; i += 1) {
    const y = ys[i];
    if (y === null) {
      close(i - 1);
      continue;
    }
    path += `${start === -1 ? "M" : "L"}${round(xs[i])},${round(y)}`;
    if (start === -1) start = i;
  }
  close(xs.length - 1);
  return path;
}

/** 由小到大排列的座標中，最接近 x 的索引；沒有資料時為 -1。 */
export function nearestIndex(xs: readonly number[], x: number): number {
  if (xs.length === 0) return -1;
  let low = 0;
  let high = xs.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (xs[middle] < x) low = middle + 1;
    else high = middle;
  }
  return low > 0 && x - xs[low - 1] <= xs[low] - x ? low - 1 : low;
}

/** 線尾標籤的擺放條件。 */
export interface LabelSlot {
  key: string;
  y: number;
}

/**
 * 把線尾標籤往上下推開，彼此至少相隔 gap，且留在 [top, bottom] 之內；
 * 順序不變，距離夠的標籤維持在線尾的高度。
 */
export function spreadLabels(slots: readonly LabelSlot[], gap: number, top: number, bottom: number): Map<string, number> {
  const sorted = [...slots].sort((a, b) => a.y - b.y);
  const ys = sorted.map((slot) => Math.min(Math.max(slot.y, top), bottom));
  for (let i = 1; i < ys.length; i += 1) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
  if (ys.length > 0 && ys[ys.length - 1] > bottom) {
    ys[ys.length - 1] = bottom;
    for (let i = ys.length - 2; i >= 0; i -= 1) ys[i] = Math.min(ys[i], ys[i + 1] - gap);
  }
  return new Map(sorted.map((slot, i) => [slot.key, ys[i]]));
}
