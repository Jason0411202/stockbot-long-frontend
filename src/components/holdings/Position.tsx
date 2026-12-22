"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { LotTable } from "@/components/ui/LotTable";
import { RegimeTag } from "@/components/ui/Seal";
import { Cell } from "@/components/ui/Sheet";
import { Trend } from "@/components/ui/Trend";
import { useMoney } from "@/hooks/useMoney";
import type { StrategyMonitorStock } from "@/lib/api/strategy-types";
import { dayLabel, daysBetween } from "@/lib/dates";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";
import type { Holding } from "@/lib/holdings";
import { distanceTo, stopLevel } from "@/lib/levels";
import { ruleLabel, type RuleLookup } from "@/lib/trades";

import styles from "./Holdings.module.css";

interface PositionProps {
  holding: Holding;
  /** 最新決策中這一檔的多空與關鍵價位。 */
  decision?: StrategyMonitorStock;
  ruleOf: RuleLookup;
  today: string;
  /** 持有多檔時，每檔再各自列出損益與現值；只有一檔時和上方合計相同，不重複。 */
  showTotals: boolean;
}

/** 一檔持股：左格是部位與停利線，右格是買進批次。 */
export function Position({ holding, decision, ruleOf, today, showTotals }: PositionProps) {
  const money = useMoney();
  const { stockId, stockName, price } = holding;
  const stop = stopLevel(decision?.levels);
  const locked = stop ? (stop.price - holding.averageCost) * holding.shares : null;
  const lots = [...holding.lots].reverse().map((lot, index) => ({
    key: `${lot.transaction_date}-${index}`,
    date: lot.transaction_date,
    reason: ruleLabel(ruleOf(lot.transaction_date, stockId, "buy"), "buy"),
    days: today ? daysBetween(lot.transaction_date, today) : null,
    price: lot.transaction_price,
    shares: lot.shares,
    cost: lot.investment_cost,
    value: price === null ? null : lot.now_value,
    profitLoss: price === null ? null : lot.predict_profit_loss,
    profitRate: price === null ? null : lot.predict_profit_rate,
  }));

  return (
    <>
      <Cell span={4}>
        <header className={styles.head}>
          <h2>
            <Link href={`/stocks/${stockId}`}>
              {stockId}
              <span>{stockName}</span>
            </Link>
          </h2>
          {decision ? <RegimeTag bull={decision.status === "evaluated" ? decision.bull : null} /> : null}
        </header>
        <dl className={styles.facts}>
          {showTotals ? (
            <Fact label="損益" note={formatPercent(holding.profitRate)} trend={holding.profitLoss}>
              {money.signed(holding.profitLoss)}
            </Fact>
          ) : null}
          <Fact label="股數">{formatShares(holding.shares)}</Fact>
          <Fact label="平均買進價">{formatNumber(holding.averageCost)}</Fact>
          <Fact label="現價" note={price === null ? "查不到行情" : priceNote(holding, today)}>
            {formatNumber(price)}
          </Fact>
          {showTotals ? <Fact label="現值">{money.amount(holding.value)}</Fact> : null}
          {stop ? (
            <Fact label="停利線" note={price === null ? undefined : `離現價 ${formatPercent(distanceTo(price, stop.price), 1)}`}>
              {formatNumber(stop.price)}
            </Fact>
          ) : null}
          {stop && locked !== null ? (
            <Fact label="在停利線賣出的損益" note={formatPercent((stop.price / holding.averageCost - 1) * 100, 1)} trend={locked}>
              {money.signed(locked)}
            </Fact>
          ) : null}
        </dl>
      </Cell>
      <Cell span={8} title="買進批次" meta={`${lots.length} 筆`} flush>
        <LotTable caption={`${stockId} 持有中的買進批次`} lots={lots} valueLabel="現值" />
      </Cell>
    </>
  );
}

/** 現價是哪一天、什麼價格。 */
function priceNote(holding: Holding, today: string): string | undefined {
  if (!holding.priceDate || !today) return undefined;
  return `${dayLabel(holding.priceDate, today)}${holding.priceBasis === "opening_fill" ? "開盤成交價" : "收盤"}`;
}

/** 部位明細的一列：名稱在左，數字與補充在右。 */
function Fact({ label, note, trend, children }: { label: string; note?: string; trend?: number | null; children: ReactNode }) {
  const value = (
    <>
      {children}
      {note ? <small>{note}</small> : null}
    </>
  );
  return (
    <div>
      <dt>{label}</dt>
      <dd>{trend === undefined ? value : <Trend of={trend}>{value}</Trend>}</dd>
    </div>
  );
}
