/** 關鍵價位：把後端列出的價位和目前價格排成一張由高到低的階梯，並算出還差多少。純函式，不依賴 React。 */

import type { StrategyLevel } from "./api/strategy-types";

/** 階梯的一列：一個關鍵價位，或目前價格所在的那一列。 */
export type LadderRow =
  | { kind: "level"; level: StrategyLevel; /** 從目前價格到這個價位的漲跌幅（%）；沒有目前價格時為 null。 */ distance: number | null }
  | { kind: "price"; price: number };

/** 從目前價格走到某個價位要漲跌多少（%）。 */
export function distanceTo(price: number, target: number): number {
  return ((target - price) / price) * 100;
}

/** 由高到低排好所有價位，並把目前價格插進它該在的位置；價位剛好等於現價時排在現價上方。 */
export function buildLadder(levels: readonly StrategyLevel[], price: number | null): LadderRow[] {
  const sorted = [...levels].sort((a, b) => b.price - a.price);
  if (price === null || !(price > 0)) return sorted.map((level) => ({ kind: "level", level, distance: null }));

  const rows: LadderRow[] = sorted.map((level) => ({ kind: "level", level, distance: distanceTo(price, level.price) }));
  const index = sorted.findIndex((level) => level.price < price);
  rows.splice(index === -1 ? rows.length : index, 0, { kind: "price", price });
  return rows;
}

/** 試單階的價位代號為 tier1…tier6。 */
const isTier = (level: StrategyLevel) => /^tier\d+$/.test(level.id);

/**
 * 接下來真的會改變決定的價位：去掉只供參考的近一年最高，試單只留往下遇到的第一階。
 * 沒有目前價格時保留最淺的一階。
 */
export function nextLevels(levels: readonly StrategyLevel[], price: number | null): StrategyLevel[] {
  const sorted = [...levels].sort((a, b) => b.price - a.price);
  const nextTier = sorted.find((level) => isTier(level) && (price === null || level.price < price));
  return sorted.filter((level) => level.id !== "high" && (!isTier(level) || level === nextTier));
}

/** 走到這個價位會做什麼：買、賣、改變多空，或只供參考。 */
export type LevelEffect = "buy" | "sell" | "regime" | "none";

export function levelEffect(level: StrategyLevel): LevelEffect {
  if (level.id === "stop") return "sell";
  if (level.id === "entry" || isTier(level)) return "buy";
  return level.id === "regime" ? "regime" : "none";
}

/** 停利線的價位；沒有持股時後端不會列出。 */
export function stopLevel(levels: readonly StrategyLevel[] | undefined): StrategyLevel | undefined {
  return levels?.find((level) => level.id === "stop");
}
