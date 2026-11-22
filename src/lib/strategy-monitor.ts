/**
 * 策略監控頁的資料狀態判斷：把 SWR 的 snapshot / error / loading 轉成頁面要顯示的單一狀態。
 * 純函式，不依賴 React。
 */

import { ApiError } from "@/lib/api/client";
import type { StrategyMonitor } from "@/lib/api/strategy-types";

/** 前端支援的快照 schema 版本；後端回傳其他版本時顯示不相容訊息。 */
export const SUPPORTED_SCHEMA_VERSION = 2;

/** 後端「尚未有任何決策快照」時回的錯誤代碼（HTTP 503，body 為 {"error":"strategy_monitor_unavailable"}）。 */
export const MONITOR_UNAVAILABLE_CODE = "strategy_monitor_unavailable";

/** 後端「指定日期沒有決策紀錄」時回的錯誤代碼（HTTP 404）。 */
export const HISTORY_NOT_FOUND_CODE = "strategy_history_not_found";

/** 決策快照區塊的顯示狀態。 */
export type SnapshotView =
  | { kind: "loading" }
  | { kind: "ready"; snapshot: StrategyMonitor }
  | { kind: "unavailable" }
  | { kind: "notFound"; date: string }
  | { kind: "incompatible"; version: number | undefined }
  | { kind: "mismatch"; requested: string; received: string }
  | { kind: "error" };

/** SWR 回傳的快照查詢結果（只取判斷所需欄位）。 */
export interface SnapshotQuery {
  snapshot?: StrategyMonitor;
  error?: unknown;
}

/**
 * 由查詢結果與使用者選的日期（空字串＝跟隨最新）決定顯示狀態。
 * 有快照時先驗 schema 版本與日期是否相符；沒有快照時依狀態碼加錯誤代碼區分
 * 「尚無決策（503）」「該日期沒有紀錄（404）」與一般錯誤（代碼不符的 503、404 與 400 都算一般錯誤）；
 * 兩者都沒有就是載入中。
 */
export function classifySnapshot(query: SnapshotQuery, selectedDate: string): SnapshotView {
  const { snapshot, error } = query;
  if (snapshot) {
    if (snapshot.schema_version !== SUPPORTED_SCHEMA_VERSION) {
      return { kind: "incompatible", version: snapshot.schema_version };
    }
    if (selectedDate && snapshot.decision_date !== selectedDate) {
      return { kind: "mismatch", requested: selectedDate, received: snapshot.decision_date };
    }
    return { kind: "ready", snapshot };
  }
  if (error) {
    if (error instanceof ApiError) {
      if (error.status === 503 && error.code === MONITOR_UNAVAILABLE_CODE) return { kind: "unavailable" };
      if (error.status === 404 && error.code === HISTORY_NOT_FOUND_CODE && selectedDate) {
        return { kind: "notFound", date: selectedDate };
      }
    }
    return { kind: "error" };
  }
  return { kind: "loading" };
}
