"use client";

import { AllocationBar } from "@/components/ui/AllocationBar";
import { LoadError, Skeleton } from "@/components/ui/feedback";
import { Cell } from "@/components/ui/Sheet";
import { Trend } from "@/components/ui/Trend";
import type { usePerformanceSummary } from "@/hooks/usePerformance";
import { useMoney } from "@/hooks/useMoney";
import { dayLabel } from "@/lib/dates";
import { formatMultiple, formatPercent } from "@/lib/format";
import type { AllocationPart } from "@/lib/overview";

import styles from "./Overview.module.css";

interface AccountPanelProps {
  query: ReturnType<typeof usePerformanceSummary>;
  today: string;
  /** 持股與現金的比例；持股資料還沒載入時為 null。 */
  allocation: readonly AllocationPart[] | null;
}

/** 首頁最重要的一格：總資產、最近一個交易日的變動、錢放在哪裡、累積損益，以及和買進持有的差距。 */
export function AccountPanel({ query, today, allocation }: AccountPanelProps) {
  const money = useMoney();
  const { summary, error, isValidating, refresh } = query;

  if (!summary) {
    return (
      <Cell span={4}>
        {error ? (
          <LoadError title="無法載入帳戶資料" busy={isValidating} onRetry={refresh} />
        ) : (
          <Skeleton lines={6} label="載入帳戶資料" />
        )}
      </Cell>
    );
  }

  const { day_change: change, backtest } = summary;
  const gap = backtest ? summary.total_equity - backtest.buy_hold.final_equity : null;
  return (
    <Cell span={4} className={styles.account}>
      <h2 className={styles.accountLabel}>總資產</h2>
      <p className={styles.total}>
        {money.amount(summary.total_equity)}
        <span>元</span>
      </p>
      {change ? (
        <p className={styles.change}>
          <span className={styles.changeDay}>{dayLabel(change.date, today)}</span>
          <Trend of={change.amount}>
            <b>{money.signed(change.amount)}</b>
            <b>{formatPercent(change.rate)}</b>
          </Trend>
        </p>
      ) : null}
      <div className={styles.allocation}>{allocation ? <AllocationBar parts={allocation} /> : null}</div>
      <dl className={styles.accountList}>
        <div>
          <dt>累積損益</dt>
          <dd>
            <Trend of={summary.total_pnl}>
              {money.signed(summary.total_pnl)}
              <small>{formatPercent(summary.total_return_rate)}</small>
            </Trend>
          </dd>
        </div>
        <div>
          <dt>投入本金</dt>
          <dd>
            {money.amount(summary.total_invested)}
            {summary.total_invested > 0 ? <small>現在是 {formatMultiple(summary.total_equity / summary.total_invested)}</small> : null}
          </dd>
        </div>
        {gap !== null ? (
          <div>
            <dt>{gap >= 0 ? "比買進持有多" : "比買進持有少"}</dt>
            <dd>{money.amount(Math.abs(gap))}</dd>
          </div>
        ) : null}
      </dl>
    </Cell>
  );
}
