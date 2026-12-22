"use client";

import Link from "next/link";
import { useMemo } from "react";

import { LoadError, MessageState, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Figure, FigureRow } from "@/components/ui/Figure";
import { Page } from "@/components/ui/Page";
import { Cell, Sheet } from "@/components/ui/Sheet";
import { Trend } from "@/components/ui/Trend";
import { useLatestDecisions } from "@/hooks/useLatestDecisions";
import { useMoney } from "@/hooks/useMoney";
import { usePerformanceSummary } from "@/hooks/usePerformance";
import { useUnrealized } from "@/hooks/usePortfolio";
import { useStrategyMonitorDates } from "@/hooks/useStrategyMonitor";
import { useToday } from "@/hooks/useToday";
import { formatPercent, formatPercentPlain } from "@/lib/format";
import { groupHoldings, holdingTotals } from "@/lib/holdings";
import { stopLevel } from "@/lib/levels";
import { holdingSentence, valuationText } from "@/lib/narrative";
import { ruleLookup } from "@/lib/trades";

import styles from "./Holdings.module.css";
import { Position } from "./Position";

/** 未實現損益頁：先說持有什麼、離停利多遠，再列合計，最後每檔一列：左邊是部位與停利線，右邊是買進批次。 */
export function Holdings() {
  const today = useToday();
  const money = useMoney();
  const { rows, error, isValidating, refresh } = useUnrealized();
  const { summary } = usePerformanceSummary();
  const decisions = useLatestDecisions();
  // 買進的原因要查決策清單；部位可能是幾個月前買的，所以用完整清單。
  const { dates } = useStrategyMonitorDates("");

  const holdings = useMemo(() => (rows ? groupHoldings(rows) : undefined), [rows]);
  const ruleOf = useMemo(() => ruleLookup(dates?.entries), [dates?.entries]);
  const stops = useMemo(() => {
    const prices = new Map<string, number>();
    for (const [stockId, stock] of decisions) {
      const stop = stopLevel(stock.levels);
      if (stop) prices.set(stockId, stop.price);
    }
    return prices;
  }, [decisions]);

  if (!holdings) {
    return (
      <Page title="未實現損益">
        <Sheet>
          <Cell>
            {error ? (
              <LoadError title="無法載入持股" busy={isValidating} onRetry={refresh} />
            ) : (
              <Skeleton lines={8} label="載入持股" />
            )}
          </Cell>
        </Sheet>
      </Page>
    );
  }

  const totals = holdingTotals(holdings);
  const equity = summary?.total_equity ?? 0;
  const first = holdings[0];
  return (
    <Page
      title="未實現損益"
      lead={holdingSentence(holdings, stops)}
      aside={first?.price ? valuationText(first.priceDate, first.priceBasis, today) : undefined}
    >
      {error ? <StaleNotice>更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice> : null}

      <Sheet>
        {holdings.length === 0 ? (
          <Cell>
            <MessageState
              title="目前沒有持股"
              description={
                <>
                  策略在等買進的條件。跌到哪裡會買，看<Link href="/strategy_monitor">策略監控</Link>的關鍵價位。
                </>
              }
            />
          </Cell>
        ) : (
          <Cell className={styles.totals}>
            <FigureRow label="持股合計">
              <Figure
                label="合計損益"
                value={<Trend of={totals.profitLoss}>{money.signed(totals.profitLoss)}</Trend>}
                note={totals.profitLoss === null ? "有持股查不到行情" : "還沒賣的帳面損益"}
              />
              <Figure label="報酬率" value={<Trend of={totals.profitLoss}>{formatPercent(totals.profitRate)}</Trend>} note="損益 ÷ 成本" />
              <Figure label="總投資成本" value={money.amount(totals.cost)} />
              <Figure label="現值" value={money.amount(totals.value)} />
              <Figure
                label="占總資產"
                value={totals.value !== null && equity > 0 ? formatPercentPlain((totals.value / equity) * 100) : "—"}
                note="其餘是現金"
              />
            </FigureRow>
          </Cell>
        )}

        {holdings.map((holding) => (
          <Position
            key={holding.stockId}
            holding={holding}
            decision={decisions.get(holding.stockId)}
            ruleOf={ruleOf}
            today={today}
            showTotals={holdings.length > 1}
          />
        ))}
      </Sheet>
    </Page>
  );
}
