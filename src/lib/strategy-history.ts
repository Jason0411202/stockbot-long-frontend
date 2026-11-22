/**
 * 策略監控的決策日期與歷史清單邏輯：前後一天、回到「跟隨最新」、狀態標籤、
 * 「不動作」日的判斷與記錄時間格式。純函式，不依賴 React。
 */

import type { StrategyHistoryEntry, StrategyMonitorHistory } from "@/lib/api/strategy-types";

/** 某決策日在清單中的前一天（更早）與後一天（更晚）；沒有時為 null。 */
export interface DateNeighbours {
  older: string | null;
  newer: string | null;
}

/** 在決策日清單中找出 current 的相鄰日期；不依賴清單排序，current 不在清單內也能用。 */
export function neighbourDates(entries: readonly StrategyHistoryEntry[], current: string): DateNeighbours {
  let older: string | null = null;
  let newer: string | null = null;
  for (const { decision_date: date } of entries) {
    if (date < current && (older === null || date > older)) older = date;
    if (date > current && (newer === null || date < newer)) newer = date;
  }
  return { older, newer };
}

/** 目前已知的最新決策日：清單最新日與「跟隨最新時正在顯示的快照日」中較晚者。 */
export function knownLatestDate(history: StrategyMonitorHistory | undefined, followedDate = ""): string {
  const newest = history?.newest_date ?? "";
  return newest > followedDate ? newest : followedDate;
}

/** 把使用者選的日期轉成選取狀態：選到已知最新一天時回到「跟隨最新」（空字串）。 */
export function toSelection(date: string, latest: string): string {
  return latest !== "" && date >= latest ? "" : date;
}

/** 把 YYYY-MM-DD 縮成 MM/DD（用於標題）；格式不符時原樣回傳。 */
export function shortDate(date: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[1]}/${match[2]}` : date;
}

/** 摘要中單一股票片段的性質：買進（含試單）、賣出、不動作，或無法判斷。 */
export type SummaryKind = "buy" | "sell" | "idle" | "other";

/** 把一行摘要（例如「00631L 多頭買進 1,234 股；00830 不動作」）拆成各檔片段並判斷性質。 */
export function summarySegments(summary: string): { text: string; kind: SummaryKind }[] {
  return summary
    .split(/[；;]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((text) => ({
      text,
      kind: text.includes("不動作")
        ? "idle"
        : text.includes("賣出")
          ? "sell"
          : text.includes("買進") || text.includes("試單")
            ? "buy"
            : "other",
    }));
}

/** 摘要是否所有股票都「不動作」（沒有任何買賣）。 */
export function isIdleSummary(summary: string): boolean {
  const segments = summarySegments(summary);
  return segments.length > 0 && segments.every((segment) => segment.kind === "idle");
}

/** 系統是否仍在回放歷史：已處理到的日期早於行情最新日。 */
export function isReplaying(history: StrategyMonitorHistory | undefined): boolean {
  return Boolean(history) && history!.latest_market_date !== "" && history!.last_processed_date < history!.latest_market_date;
}

/** 頁首狀態標籤：tone 決定顏色（ok 正常、replay 回放中、empty 尚未開始）。 */
export interface StatusPill {
  tone: "ok" | "replay" | "empty";
  text: string;
}

/** 由決策日清單回應組出頁首狀態標籤；尚未載入時回傳 null。 */
export function statusPill(history: StrategyMonitorHistory | undefined): StatusPill | null {
  if (!history) return null;
  const done = history.last_processed_date;
  if (isReplaying(history)) {
    const market = history.latest_market_date;
    return {
      tone: "replay",
      text: done ? `回放中：已處理到 ${done}（行情到 ${market}）` : `回放中：尚未處理（行情到 ${market}）`,
    };
  }
  return done ? { tone: "ok", text: `已處理到 ${done}` } : { tone: "empty", text: "尚未處理任何交易日" };
}

const RECORDED_AT = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 把 ISO 時間格式化成台北時間的「MM/DD HH:mm」；無法解析時回傳 "—"。 */
export function formatRecordedAt(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? RECORDED_AT.format(date) : "—";
}
