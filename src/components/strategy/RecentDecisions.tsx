"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/Button";
import { MessageState, Skeleton } from "@/components/ui/feedback";
import { SideSeal } from "@/components/ui/Seal";
import type { StrategyHistoryEntry, StrategyMonitorHistory } from "@/lib/api/strategy-types";
import { shortDate } from "@/lib/dates";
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
 * 點一列就切到該日；摘要只當顯示文字，買賣章與上色依 actions。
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

  if (!entries || entries.length === 0) {
    return (
      <div className={styles.notice}>
        {loading && !history ? (
          <Skeleton lines={6} label="載入決策清單" />
        ) : error && !history ? (
          <MessageState
            tone="error"
            title="無法載入決策清單"
            description="清單暫時讀不到，系統會自動再試；已顯示的決策仍可查看。"
            action={<Button onClick={onRetry}>重試</Button>}
          />
        ) : (
          <MessageState title="還沒有決策紀錄" description="系統處理完第一個交易日後，這裡就會列出每天的決策。" />
        )}
      </div>
    );
  }

  return (
    <>
      <div className={styles.scroll}>
        <ul>
          {rows.map((entry) => (
            <li key={entry.decision_date}>
              <button
                type="button"
                className={styles.row}
                aria-current={entry.decision_date === shownDate ? "date" : undefined}
                onClick={() => onSelect(entry.decision_date)}
              >
                <span className={`${styles.date} num`}>
                  <time dateTime={entry.decision_date}>{shortDate(entry.decision_date)}</time>
                  {entry.execution_mode === "catchup" ? <small>回放</small> : null}
                </span>
                <Summary entry={entry} />
              </button>
            </li>
          ))}
        </ul>
        {rows.length === 0 ? <p className={styles.empty}>近期都沒有買賣。</p> : null}
      </div>
      {idleCount > 0 || showIdle ? (
        <Button variant="quiet" className={styles.toggle} aria-pressed={showIdle} onClick={() => setShowIdle((current) => !current)}>
          {showIdle ? "只看有買賣的日子" : `顯示不動作的日子（${idleCount}）`}
        </Button>
      ) : null}
    </>
  );
}

/** 一天的摘要：有買賣的日子只列成交的那幾檔，其餘照後端的文字顯示。 */
function Summary({ entry }: { entry: StrategyHistoryEntry }) {
  const parts = summaryParts(entry.summary, entry.actions);
  const traded = parts.filter((part) => part.kind !== "none");
  return (
    <span className={styles.summary} data-idle={entry.idle || undefined}>
      {(traded.length > 0 ? traded : parts).map((part, index) => (
        <span key={index} className={styles.segment}>
          {part.kind === "none" ? null : <SideSeal side={part.kind} />}
          <span data-kind={part.kind}>{part.text}</span>
        </span>
      ))}
    </span>
  );
}
