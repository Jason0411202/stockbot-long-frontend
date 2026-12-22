"use client";

import Link from "next/link";

import { useMoney } from "@/hooks/useMoney";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";
import { ruleLabel, type Trade } from "@/lib/trades";

import { SideSeal } from "./Seal";
import styles from "./TradeList.module.css";
import { Trend } from "./Trend";

/** 交易清單：買賣章、日期、股數與成交價、原因；賣出另外列出這次賺賠。 */
export function TradeList({ trades }: { trades: readonly Trade[] }) {
  const money = useMoney();
  return (
    <ul className={styles.list}>
      {trades.map((trade) => (
        <li key={`${trade.date}-${trade.stockId}-${trade.side}`} className={styles.row}>
          <SideSeal side={trade.side} />
          <span className={`${styles.date} num`}>{trade.date}</span>
          <span className={styles.what}>
            <Link href={`/stocks/${trade.stockId}`} className={styles.stock}>
              {trade.stockId}
            </Link>
            <span className="num">
              {formatShares(trade.shares)} 股 × {formatNumber(trade.price)}
            </span>
            <span className={styles.rule}>{ruleLabel(trade.rule, trade.side)}</span>
          </span>
          <span className={`${styles.amount} num`}>
            {trade.profitLoss === undefined ? (
              money.amount(trade.amount)
            ) : (
              <Trend of={trade.profitLoss}>
                {money.signed(trade.profitLoss)}
                <small>{formatPercent(trade.profitRate, 1)}</small>
              </Trend>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
