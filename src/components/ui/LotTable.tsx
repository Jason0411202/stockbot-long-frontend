"use client";

import { useMoney } from "@/hooks/useMoney";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";

import styles from "./LotTable.module.css";
import table from "./Table.module.css";
import { Trend } from "./Trend";

/** 一筆買進，以及它現在（或賣出時）的結果；查不到行情時現值與損益為 null。 */
export interface LotRow {
  key: string;
  date: string;
  /** 買進的原因。 */
  reason: string;
  /** 從買進到現在（或賣出）的日曆天數。 */
  days: number | null;
  price: number;
  shares: number;
  cost: number;
  value: number | null;
  profitLoss: number | null;
  profitRate: number | null;
}

interface LotTableProps {
  /** 讀屏用的表格說明。 */
  caption: string;
  lots: readonly LotRow[];
  /** 現值欄的名稱：還持有時是「現值」，已賣出時是「賣得」。 */
  valueLabel: string;
}

/** 買進批次表：未實現頁列持有中的批次，已實現頁列某次賣出包含的批次。手機改成每筆三行。 */
export function LotTable({ caption, lots, valueLabel }: LotTableProps) {
  const money = useMoney();
  return (
    <table className={`${table.table} ${styles.lots}`}>
      <caption className="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">買進日</th>
          <th scope="col">原因</th>
          <th scope="col" data-num="">
            持有
          </th>
          <th scope="col" data-num="">
            買進價
          </th>
          <th scope="col" data-num="">
            股數
          </th>
          <th scope="col" data-num="">
            成本
          </th>
          <th scope="col" data-num="">
            {valueLabel}
          </th>
          <th scope="col" data-num="">
            損益
          </th>
          <th scope="col" data-num="">
            報酬率
          </th>
        </tr>
      </thead>
      <tbody>
        {lots.map((lot) => (
          <tr key={lot.key}>
            <th scope="row" className="num" data-area="date">
              {lot.date}
            </th>
            <td data-area="reason" data-soft="">
              {lot.reason}
            </td>
            <td data-area="days" data-num="" data-soft="">
              {lot.days === null ? "—" : `${formatNumber(lot.days, 0)} 天`}
            </td>
            <td data-area="price" data-num="" data-label="買進價">
              {formatNumber(lot.price)}
            </td>
            <td data-area="shares" data-num="" data-label="股數">
              {formatShares(lot.shares)}
            </td>
            <td data-area="cost" data-num="" data-label="成本">
              {money.amount(lot.cost)}
            </td>
            <td data-area="value" data-num="" data-label={valueLabel}>
              {money.amount(lot.value)}
            </td>
            <td data-area="pnl" data-num="" data-strong="">
              <Trend of={lot.profitLoss}>{money.signed(lot.profitLoss)}</Trend>
            </td>
            <td data-area="rate" data-num="">
              <Trend of={lot.profitLoss}>{formatPercent(lot.profitRate)}</Trend>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
