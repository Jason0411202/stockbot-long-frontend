"use client";

import Link from "next/link";
import { Fragment } from "react";

import { LotTable } from "@/components/ui/LotTable";
import table from "@/components/ui/Table.module.css";
import { Trend } from "@/components/ui/Trend";
import { useMoney } from "@/hooks/useMoney";
import { daysBetween } from "@/lib/dates";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";
import { ruleLabel, type Exit, type RuleLookup } from "@/lib/trades";

import styles from "./ExitTable.module.css";

/** 表格列的元素 id，讓柱狀圖可以捲到對應的那一次。 */
export const exitRowId = (exitId: string) => `exit-${exitId.replace("|", "-")}`;

interface ExitTableProps {
  exits: readonly Exit[];
  openId: string | null;
  onToggle: (id: string) => void;
  ruleOf: RuleLookup;
}

/** 賣出紀錄：同一天賣掉同一檔算一次，展開後列出當時的買進批次。 */
export function ExitTable({ exits, openId, onToggle, ruleOf }: ExitTableProps) {
  const money = useMoney();
  return (
    <table className={`${table.table} ${styles.exits}`}>
      <caption className="visually-hidden">每次賣出的損益，由新到舊</caption>
      <thead>
        <tr>
          <th scope="col">賣出日</th>
          <th scope="col">股票</th>
          <th scope="col">原因</th>
          <th scope="col" data-num="">
            最長持有
          </th>
          <th scope="col" data-num="">
            平均買進價
          </th>
          <th scope="col" data-num="">
            賣出價
          </th>
          <th scope="col" data-num="">
            股數
          </th>
          <th scope="col" data-num="">
            成本
          </th>
          <th scope="col" data-num="">
            賣得
          </th>
          <th scope="col" data-num="">
            損益
          </th>
          <th scope="col" data-num="">
            報酬率
          </th>
          <th scope="col">
            <span className="visually-hidden">批次明細</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {exits.map((exit) => {
          const open = exit.id === openId;
          const lotsId = `${exitRowId(exit.id)}-lots`;
          return (
            <Fragment key={exit.id}>
              <tr id={exitRowId(exit.id)} className={styles.row} data-open={open || undefined}>
                <th scope="row" className="num" data-area="date">
                  {exit.date}
                </th>
                <td data-area="stock">
                  <Link href={`/stocks/${exit.stockId}`} className={styles.stock}>
                    {exit.stockId}
                  </Link>
                </td>
                <td data-area="reason" data-soft="">
                  {ruleLabel(exit.rule, "sell")}
                </td>
                <td data-area="days" data-num="" data-soft="">
                  {formatNumber(exit.holdingDays, 0)} 天
                </td>
                <td data-area="buy" data-num="" data-label="均價">
                  {formatNumber(exit.averageCost)}
                </td>
                <td data-area="sell" data-num="" data-label="賣出價">
                  {formatNumber(exit.sellPrice)}
                </td>
                <td data-area="shares" data-num="" data-label="股數">
                  {formatShares(exit.shares)}
                </td>
                <td data-area="cost" data-num="" data-label="成本">
                  {money.amount(exit.cost)}
                </td>
                <td data-area="revenue" data-num="" data-label="賣得">
                  {money.amount(exit.revenue)}
                </td>
                <td data-area="pnl" data-num="" data-strong="">
                  <Trend of={exit.profitLoss}>{money.signed(exit.profitLoss)}</Trend>
                </td>
                <td data-area="rate" data-num="">
                  <Trend of={exit.profitLoss}>{formatPercent(exit.profitRate)}</Trend>
                </td>
                <td data-area="toggle" className={styles.toggleCell}>
                  <button
                    type="button"
                    className={styles.toggle}
                    aria-expanded={open}
                    aria-controls={open ? lotsId : undefined}
                    aria-label={`${exit.lots.length} 批：${exit.date} 賣出 ${exit.stockId} 的買進批次`}
                    onClick={() => onToggle(exit.id)}
                  >
                    {exit.lots.length} 批
                    <svg width="10" height="7" viewBox="0 0 10 7" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                      <path d="M1 1.25 5 5.25l4-4" />
                    </svg>
                  </button>
                </td>
              </tr>
              {open ? (
                <tr id={lotsId} className={styles.lots}>
                  <td colSpan={12}>
                    <LotTable
                      caption={`${exit.date} 賣出 ${exit.stockId} 的買進批次`}
                      valueLabel="賣得"
                      lots={[...exit.lots].reverse().map((lot, index) => ({
                        key: `${lot.buy_date}-${index}`,
                        date: lot.buy_date,
                        reason: ruleLabel(ruleOf(lot.buy_date, lot.stock_id, "buy"), "buy"),
                        days: daysBetween(lot.buy_date, lot.sell_date),
                        price: lot.purchase_price,
                        shares: lot.shares,
                        cost: lot.investment_cost,
                        value: lot.revenue,
                        profitLoss: lot.profit_loss,
                        profitRate: lot.profit_rate,
                      }))}
                    />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
