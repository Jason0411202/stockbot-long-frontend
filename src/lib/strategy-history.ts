/**
 * 策略監控的決策日期與歷史清單邏輯：前後一天、回到「跟隨最新」、下拉依月份分組、
 * 清單摘要的買賣上色、處理進度標籤與記錄時間格式。純函式，不依賴 React。
 */

import type {
  StrategyHistoryAction,
  StrategyHistoryEntry,
  StrategyMonitorHistory,
} from "@/lib/api/strategy-types";

/** 「最近的決策」與輕量輪詢向後端要的筆數（只取最新 N 筆，完整清單另外讀取）。 */
export const RECENT_DECISIONS_LIMIT = 30;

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

/** 目前已知的最新決策日：清單回報的最新日與「跟隨最新時正在顯示的快照日」中較晚者。 */
export function knownLatestDate(newestDate: string, followedDate = ""): string {
  return newestDate > followedDate ? newestDate : followedDate;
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

/** 日期下拉的一個月份群組（YYYY-MM）。 */
export interface MonthGroup {
  month: string;
  entries: StrategyHistoryEntry[];
}

/** 依相鄰的年月把清單分組（保留原順序），讓上千個決策日的下拉能以月份為單位瀏覽。 */
export function groupByMonth(entries: readonly StrategyHistoryEntry[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const entry of entries) {
    const month = entry.decision_date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.entries.push(entry);
    else groups.push({ month, entries: [entry] });
  }
  return groups;
}

/** 清單摘要片段的上色依據：買進紅、賣出綠，其餘不上色。 */
export type SummaryKind = "buy" | "sell" | "none";

/** 摘要中的一個片段（通常是一檔股票的一句話）與其買賣性質。 */
export interface SummaryPart {
  text: string;
  kind: SummaryKind;
}

/**
 * 把摘要文字依分號拆成各檔片段（只做版面切分，不解讀文字內容），
 * 片段提到哪一檔有成交（由 actions 的 stock_id 判斷）就依該筆買賣方向上色。
 */
export function summaryParts(summary: string, actions: readonly StrategyHistoryAction[] = []): SummaryPart[] {
  return summary
    .split(/[；;]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((text) => {
      const action = actions.find((candidate) => text.includes(candidate.stock_id));
      return { text, kind: action ? action.side : "none" };
    });
}

/** 決策日清單的簽名（決策日數量與最新日）；改變代表有新決策日或清單被重建，需要重抓完整清單。 */
export function historySignature(history: StrategyMonitorHistory | undefined): string {
  return history ? `${historyTotal(history)}:${history.newest_date}` : "";
}

/** 決策日總數：用後端回報的 total（帶 limit 時 entries 只是一部分），缺少時退回已載入的筆數。 */
export function historyTotal(history: StrategyMonitorHistory | undefined): number {
  return history ? (history.total ?? history.entries.length) : 0;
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
