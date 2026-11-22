"use client";

import { Button } from "@/components/ui/Button";
import type { StrategyMonitorHistory } from "@/lib/api/strategy-types";
import { neighbourDates, statusPill } from "@/lib/strategy-history";

import styles from "./MonitorToolbar.module.css";

interface MonitorToolbarProps {
  history?: StrategyMonitorHistory;
  /** 決策日清單讀取失敗（已載入的決策仍可查看）。 */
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

/** 頁首工具列：前一天／後一天、決策日下拉、回到最新，以及清單回報的處理進度標籤。 */
export function MonitorToolbar({
  history,
  historyError,
  historyBusy,
  onRetryHistory,
  shownDate,
  following,
  onSelect,
}: MonitorToolbarProps) {
  const entries = history?.entries ?? [];
  const { older, newer } = neighbourDates(entries, shownDate);
  const pill = statusPill(history);
  const inList = entries.some((entry) => entry.decision_date === shownDate);

  return (
    <div className={styles.toolbar}>
      <div className={styles.dateGroup} role="group" aria-label="切換決策日">
        <Button size="sm" disabled={!older} onClick={() => older && onSelect(older)} aria-label="前一天">
          <span aria-hidden="true">←</span>
          <span className={styles.btnText}>前一天</span>
        </Button>
        <select
          className={`${styles.select} num`}
          aria-label="決策日期"
          value={shownDate}
          disabled={entries.length === 0 && !shownDate}
          onChange={(event) => onSelect(event.target.value)}
        >
          {!shownDate ? <option value="">尚無決策日</option> : null}
          {!inList && shownDate ? <option value={shownDate}>{shownDate}</option> : null}
          {entries.map((entry) => (
            <option key={entry.decision_date} value={entry.decision_date}>
              {entry.decision_date}
              {entry.decision_date === history?.newest_date ? " · 最新" : ""}
              {entry.execution_mode === "catchup" ? " · 回放" : ""}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={!newer} onClick={() => newer && onSelect(newer)} aria-label="後一天">
          <span className={styles.btnText}>後一天</span>
          <span aria-hidden="true">→</span>
        </Button>
        {!following ? (
          <Button size="sm" variant="solid" onClick={() => onSelect("")}>
            回到最新
          </Button>
        ) : null}
      </div>

      <div className={styles.status}>
        {pill ? (
          <span className={styles.pill} data-tone={pill.tone} role="status">
            <span className={styles.dot} aria-hidden="true" />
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
