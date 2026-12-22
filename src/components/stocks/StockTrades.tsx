"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { MessageState } from "@/components/ui/feedback";
import { SideSeal } from "@/components/ui/Seal";
import table from "@/components/ui/Table.module.css";
import { Trend } from "@/components/ui/Trend";
import { useMoney } from "@/hooks/useMoney";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";
import { ruleLabel, type Trade } from "@/lib/trades";

import styles from "./StockTrades.module.css";

/** 一開始列出的筆數；全期可能有上百筆，其餘按了才展開。 */
const INITIAL = 12;

interface StockTradesProps {
  /** 由新到舊的買賣。 */
  trades: readonly Trade[];
  /** 目前仍持有的買進日。 */
  openDates: ReadonlySet<string>;
}

/** 個股的買賣紀錄：買進標示是否還持有，賣出列出這次的損益。 */
export function StockTrades({ trades, openDates }: StockTradesProps) {
  const money = useMoney();
  const [all, setAll] = useState(false);
  if (trades.length === 0) {
    return <MessageState title="這段期間沒有買賣" description="選長一點的時間範圍，可以看到更早的紀錄。" />;
  }
  const shown = all ? trades : trades.slice(0, INITIAL);
  return (
    <>
      <table className={`${table.table} ${styles.trades}`}>
        <caption className="visually-hidden">買賣紀錄，由新到舊</caption>
        <thead>
          <tr>
            <th scope="col">日期</th>
            <th scope="col">買賣</th>
            <th scope="col">原因</th>
            <th scope="col" data-num="">
              成交價
            </th>
            <th scope="col" data-num="">
              股數
            </th>
            <th scope="col" data-num="">
              金額
            </th>
            <th scope="col" data-num="">
              結果
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((trade) => (
            <tr key={`${trade.date}-${trade.side}`}>
              <th scope="row" className="num" data-area="date">
                {trade.date}
              </th>
              <td data-area="side">
                <SideSeal side={trade.side} />
              </td>
              <td data-area="reason" data-soft="">
                {ruleLabel(trade.rule, trade.side)}
              </td>
              <td data-area="price" data-num="" data-label="成交價">
                {formatNumber(trade.price)}
              </td>
              <td data-area="shares" data-num="" data-label="股數">
                {formatShares(trade.shares)}
              </td>
              <td data-area="amount" data-num="" data-label="金額">
                {money.amount(trade.amount)}
              </td>
              <td data-area="result" data-num="">
                {trade.profitLoss === undefined ? (
                  <span data-soft="">{openDates.has(trade.date) ? "還持有" : "已賣掉"}</span>
                ) : (
                  <Trend of={trade.profitLoss}>
                    <b>{money.signed(trade.profitLoss)}</b>
                    <span className={styles.rate}>{formatPercent(trade.profitRate, 1)}</span>
                  </Trend>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {trades.length > shown.length ? (
        <div className={styles.more}>
          <Button onClick={() => setAll(true)}>列出其餘 {trades.length - shown.length} 筆</Button>
        </div>
      ) : null}
    </>
  );
}
