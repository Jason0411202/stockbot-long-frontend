"use client";

import Link from "next/link";
import { useMemo } from "react";

import { ComparisonTable } from "@/components/performance/ComparisonTable";
import { LoadError, MessageState, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Figure, FigureRow } from "@/components/ui/Figure";
import { Cell, Sheet } from "@/components/ui/Sheet";
import { TradeList } from "@/components/ui/TradeList";
import { Trend } from "@/components/ui/Trend";
import { useMoney } from "@/hooks/useMoney";
import { usePerformanceSummary } from "@/hooks/usePerformance";
import { useRealized, useUnrealized } from "@/hooks/usePortfolio";
import { useStockStatistics } from "@/hooks/useStocks";
import { useStrategyMonitor, useStrategyMonitorHistory } from "@/hooks/useStrategyMonitor";
import { useToday } from "@/hooks/useToday";
import { formatNumber, formatPercentPlain } from "@/lib/format";
import { groupHoldings } from "@/lib/holdings";
import { statusSentences, valuationText } from "@/lib/narrative";
import { allocation } from "@/lib/overview";
import { classifySnapshot } from "@/lib/strategy-monitor";
import { collectTrades } from "@/lib/trades";

import { AccountPanel } from "./AccountPanel";
import { DecisionPanel } from "./DecisionPanel";
import { EquityChart } from "./EquityChart";
import styles from "./Overview.module.css";

const RECENT_TRADES = 6;

/**
 * 總覽：先用一兩句話說現況，再依序是總資產與走勢、資金與損益、今天的決策與關鍵價位、
 * 和買進持有的對照、最近的買賣。各區塊各自載入，任何一支失敗都不影響其他區塊。
 */
export function Overview() {
  const today = useToday();
  const summaryQuery = usePerformanceSummary();
  const monitorQuery = useStrategyMonitor();
  const { history } = useStrategyMonitorHistory();
  const unrealized = useUnrealized();
  const realized = useRealized();
  const { rows: statistics } = useStockStatistics();

  const { summary } = summaryQuery;
  const holdings = useMemo(() => (unrealized.rows ? groupHoldings(unrealized.rows) : undefined), [unrealized.rows]);
  const trades = useMemo(
    () =>
      unrealized.rows && realized.rows
        ? collectTrades(unrealized.rows, realized.rows, history?.entries).slice(0, RECENT_TRADES)
        : undefined,
    [unrealized.rows, realized.rows, history?.entries],
  );
  const names = useMemo(() => new Map((statistics ?? []).map((row) => [row.stock_id, row.stock_name])), [statistics]);
  const prices = useMemo(
    () => new Map((statistics ?? []).filter((row) => row.today_price > 0).map((row) => [row.stock_id, row.today_price])),
    [statistics],
  );

  const view = classifySnapshot(monitorQuery, "");
  const sentences =
    view.kind === "ready"
      ? statusSentences(
          view.snapshot,
          holdings ? { heldIds: holdings.map((holding) => holding.stockId), cashRatio: summary?.cash_ratio ?? null } : null,
          today,
        )
      : view.kind === "unavailable"
        ? { trading: "系統正在回放歷史。", standing: "稍後就會出現第一天的決策。" }
        : null;

  return (
    <div className={styles.page}>
      <header className={styles.statement}>
        <h1 className="visually-hidden">長線股票模擬交易系統</h1>
        <p className={styles.sentence}>
          {sentences ? (
            <>
              <b>{sentences.trading}</b>
              {sentences.standing}
            </>
          ) : view.kind === "loading" ? (
            <span className={styles.sentencePlaceholder} aria-label="載入現況" />
          ) : (
            "暫時讀不到最新的決策。"
          )}
        </p>
        <p className={styles.asOf}>{valuationText(summary?.valuation_date, summary?.valuation_basis, today)}</p>
      </header>

      {summary && summaryQuery.error ? <StaleNotice>更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice> : null}

      <Sheet>
        <AccountPanel
          query={summaryQuery}
          today={today}
          allocation={summary && holdings ? allocation(holdings, summary.total_equity, summary.current_cash) : null}
        />
        <EquityChart />
        {summary ? (
          <Cell className={styles.figures}>
            <MoneyFigures summary={summary} />
          </Cell>
        ) : null}
        <DecisionPanel query={monitorQuery} today={today} names={names} prices={prices} />

        <Cell id="compare" span={6} title="策略和買進持有比" meta={summary?.backtest ? `${summary.backtest.span_start} 起，${formatNumber(summary.backtest.years, 1)} 年` : undefined}>
          {summary?.backtest ? (
            <ComparisonTable backtest={summary.backtest} brief />
          ) : summary ? (
            <MessageState title="還沒有對照結果" description="行情資料不足以計算全期績效時，這裡會先空著。" />
          ) : summaryQuery.error ? (
            <LoadError title="無法載入績效對照" busy={summaryQuery.isValidating} onRetry={summaryQuery.refresh} />
          ) : (
            <Skeleton lines={5} label="載入績效對照" />
          )}
        </Cell>

        <Cell
          id="trades"
          span={6}
          title="最近的買賣"
          actions={
            <Link href="/realized_gains_losses" className={styles.link}>
              全部賣出紀錄
            </Link>
          }
        >
          {trades ? (
            trades.length > 0 ? (
              <TradeList trades={trades} />
            ) : (
              <MessageState title="還沒有買賣過" description="第一筆成交後會列在這裡。" />
            )
          ) : unrealized.error || realized.error ? (
            <LoadError
              title="無法載入買賣紀錄"
              busy={unrealized.isValidating || realized.isValidating}
              onRetry={() => {
                void unrealized.refresh();
                void realized.refresh();
              }}
            />
          ) : (
            <Skeleton lines={6} label="載入買賣紀錄" />
          )}
        </Cell>
      </Sheet>
    </div>
  );
}

/** 四個組成總資產的數字；持股＋現金＝總資產，已實現＋未實現＝累積損益。 */
function MoneyFigures({ summary }: { summary: NonNullable<ReturnType<typeof usePerformanceSummary>["summary"]> }) {
  const money = useMoney();
  return (
    <FigureRow label="資金與損益">
      <Figure label="持股市值" value={money.amount(summary.holding_value)} note={`占 ${formatPercentPlain(summary.holding_ratio)}`} />
      <Figure label="現金" value={money.amount(summary.current_cash)} note={`占 ${formatPercentPlain(summary.cash_ratio)}`} />
      <Figure
        label={<Link href="/unrealized_gains_losses">未實現損益</Link>}
        value={<Trend of={summary.unrealized_pnl}>{money.signed(summary.unrealized_pnl)}</Trend>}
        note="還沒賣的帳面損益"
      />
      <Figure
        label={<Link href="/realized_gains_losses">已實現損益</Link>}
        value={<Trend of={summary.realized_pnl}>{money.signed(summary.realized_pnl)}</Trend>}
        note="已經賣掉的實際損益"
      />
    </FigureRow>
  );
}
