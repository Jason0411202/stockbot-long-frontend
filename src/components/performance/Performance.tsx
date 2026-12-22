"use client";

import { LoadError, MessageState, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Figure, FigureRow } from "@/components/ui/Figure";
import { Page } from "@/components/ui/Page";
import { Cell, Sheet } from "@/components/ui/Sheet";
import { useMoney } from "@/hooks/useMoney";
import { usePerformanceSummary } from "@/hooks/usePerformance";
import type { BacktestPerformance } from "@/lib/api/types";
import { formatNumber, formatPercentPlain } from "@/lib/format";
import { performanceSentence } from "@/lib/narrative";

import { AnnualReturns } from "./AnnualReturns";
import { ComparisonTable } from "./ComparisonTable";
import styles from "./Performance.module.css";
import { Trends } from "./Trends";

/** 策略績效頁：先和買進持有比結果，再看逐年報酬，最後是可以自選指標的走勢圖。 */
export function Performance() {
  const { summary, error, isValidating, refresh } = usePerformanceSummary();
  const backtest = summary?.backtest;
  return (
    <Page
      title="策略績效"
      lead={backtest ? performanceSentence(backtest) : undefined}
      aside={backtest ? `回測期間 ${backtest.span_start} 到 ${backtest.span_end}` : undefined}
    >
      {error && summary ? <StaleNotice>更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice> : null}
      <Sheet>
        {backtest ? (
          <Results backtest={backtest} />
        ) : (
          <Cell>
            {summary ? (
              <MessageState title="還沒有回測結果" description="行情資料不足，或回測暫時算不出來；系統下次更新時會再試。" />
            ) : error ? (
              <LoadError title="無法載入績效摘要" busy={isValidating} onRetry={refresh} />
            ) : (
              <Skeleton lines={7} label="載入績效摘要" />
            )}
          </Cell>
        )}
        <Trends />
      </Sheet>
      <p className={styles.note}>
        「策略」是用目前的規則從頭重跑一次的回測，「模擬帳本」是系統每天記下的帳；換新版本時帳本也會從頭重放，所以兩條線通常重疊。收盤價還沒到齊的那天不列入走勢。
      </p>
    </Page>
  );
}

/** 結果對照、逐年報酬與交易次數。 */
function Results({ backtest }: { backtest: BacktestPerformance }) {
  const money = useMoney();
  const { annual_returns: years, final_cash: cash, strategy } = backtest;
  const hasYears = Boolean(years?.length);
  return (
    <>
      <Cell id="compare" span={hasYears ? 6 : 12} title="和買進持有比" meta="同樣的本金，第一天就買滿、之後不動">
        <ComparisonTable backtest={backtest} />
      </Cell>
      {hasYears ? (
        <Cell id="years" span={6} title="逐年報酬">
          <AnnualReturns years={years ?? []} spanStart={backtest.span_start} spanEnd={backtest.span_end} />
        </Cell>
      ) : null}
      <Cell className={styles.flush}>
        <FigureRow label="策略的交易統計">
          <Figure label="買進" value={`${formatNumber(backtest.buys, 0)} 次`} />
          <Figure label="賣出" value={`${formatNumber(backtest.sells, 0)} 次`} note={`其中 ${formatNumber(backtest.trail_sells, 0)} 次是停利出場`} />
          <Figure label="投入本金" value={money.amount(backtest.total_in)} note="期初一次投入" />
          <Figure
            label="期末現金"
            value={money.amount(cash)}
            note={strategy.final_equity > 0 ? `占資產 ${formatPercentPlain((cash / strategy.final_equity) * 100)}` : undefined}
          />
        </FigureRow>
      </Cell>
    </>
  );
}
