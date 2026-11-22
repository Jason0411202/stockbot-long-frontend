"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/Button";
import { MessageState, TableSkeleton } from "@/components/ui/feedback";
import type { StrategyMonitorHistory } from "@/lib/api/strategy-types";
import { summaryParts } from "@/lib/strategy-history";

import styles from "./RecentDecisions.module.css";

interface RecentDecisionsProps {
  /** 最近的決策日（輕量輪詢取得的最新 N 筆，由新到舊）。 */
  history?: StrategyMonitorHistory;
  error: boolean;
  loading: boolean;
  /** 目前顯示的決策日（在清單中標示）。 */
  shownDate: string;
  onSelect: (date: string) => void;
  onRetry: () => void;
}

/**
 * 最近的決策：由新到舊列出每個決策日的摘要，預設收起後端標示為 idle（全部不動作）的日子，
 * 點一列就切到該日；摘要只當顯示文字，買賣上色依 actions。
 */
export function RecentDecisions({ history, error, loading, shownDate, onSelect, onRetry }: RecentDecisionsProps) {
  const [showIdle, setShowIdle] = useState(false);
  const entries = history?.entries;

  // 目前選到的那一天即使不動作也保留在清單內，其餘不動作的日子依開關顯示。
  const { rows, idleCount } = useMemo(() => {
    const all = entries ?? [];
    return {
      rows: all.filter((entry) => showIdle || !entry.idle || entry.decision_date === shownDate),
      idleCount: all.filter((entry) => entry.idle && entry.decision_date !== shownDate).length,
    };
  }, [entries, showIdle, shownDate]);

  if (loading && !history) return <TableSkeleton rows={4} cols={2} />;
  if (error && !history) {
    return (
      <MessageState
        tone="error"
        title="無法載入決策清單"
        description="清單暫時讀不到，已顯示的決策仍可查看。"
        action={<Button onClick={onRetry}>重試</Button>}
      />
    );
  }
  if (!entries || entries.length === 0) {
    return <MessageState title="還沒有決策紀錄" description="系統處理完第一個交易日後，這裡就會列出每天的決策。" />;
  }

  return (
    <div className={styles.recent}>
      <ul className={styles.list}>
        {rows.map((entry) => (
          <li key={entry.decision_date}>
            <button
              type="button"
              className={styles.row}
              aria-current={entry.decision_date === shownDate ? "date" : undefined}
              onClick={() => onSelect(entry.decision_date)}
            >
              <span className={`${styles.date} num`}>{entry.decision_date}</span>
              <span className={styles.summary} data-idle={entry.idle || undefined}>
                {summaryParts(entry.summary, entry.actions).map((part, index) => (
                  <span key={index} className={styles.segment} data-kind={part.kind}>
                    {part.text}
                  </span>
                ))}
              </span>
              {entry.execution_mode === "catchup" ? <span className={styles.tag}>回放</span> : null}
            </button>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className={styles.empty}>近期都沒有買賣。</p> : null}
      {idleCount > 0 || showIdle ? (
        <div className={styles.actions}>
          <Button size="sm" aria-pressed={showIdle} onClick={() => setShowIdle((current) => !current)}>
            {showIdle ? "只看有買賣的日子" : `顯示不動作的日子（${idleCount}）`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
