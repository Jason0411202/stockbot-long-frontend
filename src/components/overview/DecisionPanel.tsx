"use client";

import Link from "next/link";

import { StockDecisions } from "@/components/strategy/StockDecisions";
import { LoadError, MessageState, Skeleton } from "@/components/ui/feedback";
import { Cell } from "@/components/ui/Sheet";
import type { useStrategyMonitor } from "@/hooks/useStrategyMonitor";
import { dayLabel } from "@/lib/dates";
import { classifySnapshot } from "@/lib/strategy-monitor";

import styles from "./Overview.module.css";

interface DecisionPanelProps {
  query: ReturnType<typeof useStrategyMonitor>;
  today: string;
  names: ReadonlyMap<string, string>;
  /** 各檔最近的估值價；沒有時退回決策當時的開盤價。 */
  prices: ReadonlyMap<string, number>;
}

/** 首頁的今日決策：每檔做了什麼、為什麼，以及接下來哪些價位會改變決定。 */
export function DecisionPanel({ query, today, names, prices }: DecisionPanelProps) {
  const view = classifySnapshot(query, "");
  const link = (
    <Link href="/strategy_monitor" className={styles.link}>
      逐條看規則
    </Link>
  );

  if (view.kind !== "ready") {
    return (
      <Cell id="decision" title="最近的決策" actions={link}>
        {view.kind === "loading" ? (
          <Skeleton lines={5} label="載入決策" />
        ) : view.kind === "unavailable" ? (
          <MessageState title="還沒有決策紀錄" description="系統正在回放歷史，稍後就會出現第一天的決策。" />
        ) : (
          <LoadError title="無法載入決策" busy={query.isValidating} onRetry={query.refresh} />
        )}
      </Cell>
    );
  }

  const { snapshot } = view;
  const day = dayLabel(snapshot.decision_date, today);
  return (
    <Cell id="decision" title={day === "今天" ? "今天的決策" : `${day} 的決策`} meta="每個交易日開盤後決定一次" actions={link} flush>
      <StockDecisions stocks={snapshot.stocks} names={names} prices={prices} brief />
    </Cell>
  );
}
