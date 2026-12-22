"use client";

import { useMemo } from "react";

import { Button } from "@/components/ui/Button";
import type { StrategyHistoryEntry } from "@/lib/api/strategy-types";
import { groupByMonth, neighbourDates, type StatusPill } from "@/lib/strategy-history";

import styles from "./MonitorToolbar.module.css";

interface MonitorToolbarProps {
  /** 日期下拉與前後一天使用的決策日清單（由新到舊）。 */
  entries: readonly StrategyHistoryEntry[];
  /** 清單回報的最新決策日（下拉中標示「最新」）。 */
  newestDate: string;
  /** 處理進度；清單尚未載入時為 null。 */
  pill: StatusPill | null;
  /** 決策日清單讀取失敗而不完整（已載入的決策仍可查看）。 */
  historyError: boolean;
  historyBusy: boolean;
  onRetryHistory: () => void;
  /** 目前顯示的決策日。 */
  shownDate: string;
  /** 是否在跟隨最新（未手動選定過去的日期）。 */
  following: boolean;
  /** 選定日期；空字串代表回到跟隨最新。 */
  onSelect: (date: string) => void;
}

/** 標題列右側的日期工具：前一天／後一天、決策日下拉（依月份分組）、回到最新，以及處理進度。 */
export function MonitorToolbar({
  entries,
  newestDate,
  pill,
  historyError,
  historyBusy,
  onRetryHistory,
  shownDate,
  following,
  onSelect,
}: MonitorToolbarProps) {
  const { older, newer } = neighbourDates(entries, shownDate);
  const inList = entries.some((entry) => entry.decision_date === shownDate);
  const groups = useMemo(() => groupByMonth(entries), [entries]);

  return (
    <div className={styles.toolbar}>
      <div className={styles.dates} role="group" aria-label="切換決策日">
        <Button className={styles.step} disabled={!older} onClick={() => older && onSelect(older)} aria-label="前一天">
          <Chevron />
          <span>前一天</span>
        </Button>
        <span className={styles.selectWrap}>
          <select
            className={`${styles.select} num`}
            aria-label="決策日期"
            value={shownDate}
            disabled={entries.length === 0 && !shownDate}
            onChange={(event) => onSelect(event.target.value)}
          >
            {!shownDate ? <option value="">尚無決策日</option> : null}
            {!inList && shownDate ? <option value={shownDate}>{shownDate}</option> : null}
            {groups.map((group) => (
              <optgroup key={group.month} label={group.month}>
                {group.entries.map((entry) => (
                  <option key={entry.decision_date} value={entry.decision_date}>
                    {entry.decision_date}
                    {entry.decision_date === newestDate ? " · 最新" : ""}
                    {entry.execution_mode === "catchup" ? " · 回放" : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </span>
        <Button className={styles.step} disabled={!newer} onClick={() => newer && onSelect(newer)} aria-label="後一天">
          <span>後一天</span>
          <Chevron next />
        </Button>
        {!following ? (
          <Button variant="solid" onClick={() => onSelect("")}>
            回到最新
          </Button>
        ) : null}
      </div>

      <div className={styles.status}>
        {pill ? (
          <span className={styles.progress} data-tone={pill.tone} role="status">
            {pill.text}
          </span>
        ) : null}
        {historyError ? (
          <span className={styles.historyError} role="alert">
            決策日清單暫時無法載入
            <Button size="sm" disabled={historyBusy} onClick={onRetryHistory}>
              重試
            </Button>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** 前後一天的箭頭。 */
function Chevron({ next = false }: { next?: boolean }) {
  return (
    <svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d={next ? "M1.5 1.5 6 6l-4.5 4.5" : "M6.5 1.5 2 6l4.5 4.5"} />
    </svg>
  );
}
