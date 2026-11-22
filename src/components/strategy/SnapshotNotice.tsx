"use client";

import { Button } from "@/components/ui/Button";
import { MessageState, TableSkeleton } from "@/components/ui/feedback";
import { SUPPORTED_SCHEMA_VERSION, type SnapshotView } from "@/lib/strategy-monitor";

import styles from "./strategy.module.css";

interface SnapshotNoticeProps {
  /** 尚未取得可顯示快照的狀態（ready 由呼叫端自行處理）。 */
  view: Exclude<SnapshotView, { kind: "ready" }>;
  retrying: boolean;
  onRetry: () => void;
  onLatest: () => void;
}

/** 決策快照還不能顯示時的替代內容：載入中、尚無決策、該日沒有紀錄、版本不相容或讀取失敗。 */
export function SnapshotNotice({ view, retrying, onRetry, onLatest }: SnapshotNoticeProps) {
  switch (view.kind) {
    case "loading":
      return (
        <div role="status" aria-label="載入決策">
          <TableSkeleton rows={4} cols={3} />
          <p className={styles.loadingText}>正在取得決策…</p>
        </div>
      );
    case "unavailable":
      return (
        <MessageState
          title="還沒有決策紀錄"
          description="系統正在回放歷史，稍後就會出現第一天的決策。"
        />
      );
    case "notFound":
      return (
        <MessageState
          title={`${view.date} 沒有決策紀錄`}
          description="這天可能不是交易日，或系統還沒處理到。"
          action={<Button onClick={onLatest}>回到最新</Button>}
        />
      );
    case "incompatible":
      return (
        <MessageState
          tone="error"
          title="策略資料版本不相容"
          description={`後端的資料版本是 ${view.version ?? "未知"}，這個畫面只支援版本 ${SUPPORTED_SCHEMA_VERSION}，請更新前端後再查看。`}
        />
      );
    case "mismatch":
      return (
        <MessageState
          tone="error"
          title="決策日期不符"
          description={`選的是 ${view.requested}，後端回傳的卻是 ${view.received}，請稍後重試。`}
          action={<Button onClick={onRetry} disabled={retrying}>重新載入</Button>}
        />
      );
    case "error":
      return (
        <MessageState
          tone="error"
          title="無法載入決策"
          description="目前讀不到這一天的決策，請稍後重新載入或選擇其他日期。"
          action={<Button onClick={onRetry} disabled={retrying}>重新載入</Button>}
        />
      );
  }
}
