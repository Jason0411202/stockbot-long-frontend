"use client";

import { useMemo, type CSSProperties } from "react";

import { RegimeTag } from "@/components/ui/Seal";
import { Segmented } from "@/components/ui/Segmented";
import type { StrategyDefinition, StrategyMonitorStock } from "@/lib/api/strategy-types";
import { formatNumber, formatShares } from "@/lib/format";
import {
  ALL_STOCKS,
  buildPseudocodeRows,
  MARK_GLYPH,
  MARK_LABEL,
  type PseudocodeMark,
  type PseudocodeOrder,
  type PseudocodeRow,
} from "@/lib/strategy-path";

import styles from "./PseudocodeSection.module.css";

interface PseudocodeSectionProps {
  definition: StrategyDefinition;
  /** 當天各檔股票的路徑；尚無快照時為空，虛擬碼只顯示規則本身。 */
  stocks: StrategyMonitorStock[];
  filter: string;
}

/**
 * 交易策略虛擬碼：左邊是規則（依縮排逐行列出），右邊每檔一欄，寫出那條規則成不成立和依據。
 * 從上往下看一欄，就是那一檔當天的決策過程；沒有股票走到的規則用淡色。
 */
export function PseudocodeSection({ definition, stocks, filter }: PseudocodeSectionProps) {
  const rows = useMemo(
    () => buildPseudocodeRows(definition.lines, stocks, filter),
    [definition.lines, stocks, filter],
  );
  const groups = useMemo(() => groupBySection(rows), [rows]);
  const visible = filter === ALL_STOCKS ? stocks : stocks.filter((stock) => stock.stock_id === filter);

  return (
    <>
      <p className={styles.intro}>
        {definition.intro.map((text) => (
          <span key={text}>{text}</span>
        ))}
        {visible.length > 0 ? <span>淡色的規則這天沒有走到。</span> : null}
      </p>
      <table className={styles.table} data-columns={visible.length}>
        <caption className="visually-hidden">交易策略的規則，以及各檔當天的判斷結果</caption>
        <thead>
          <tr>
            <th scope="col">規則</th>
            {visible.map((stock) => (
              <th key={stock.stock_id} scope="col">
                <span>{stock.stock_id}</span>
                <RegimeTag bull={stock.status === "evaluated" ? stock.bull : null} />
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group, index) => (
          <tbody key={index}>
            {group.map((row, line) => (
              <Rule key={`${line}-${row.line.id || row.line.text}`} row={row} stocks={visible} />
            ))}
          </tbody>
        ))}
      </table>
    </>
  );
}

/** 以沒有縮排的標題行為界，把規則分成幾組。 */
function groupBySection(rows: readonly PseudocodeRow[]): PseudocodeRow[][] {
  const groups: PseudocodeRow[][] = [];
  for (const row of rows) {
    if (row.line.depth === 0 || groups.length === 0) groups.push([row]);
    else groups[groups.length - 1].push(row);
  }
  return groups;
}

/** 一條規則：標題行橫跨整列，其餘每檔一格。 */
function Rule({ row, stocks }: { row: PseudocodeRow; stocks: readonly StrategyMonitorStock[] }) {
  const { line, action, reached, fired, marks, orders } = row;
  const heading = line.depth === 0 && marks.length === 0;
  return (
    <tr
      className={styles.rule}
      data-heading={heading || undefined}
      data-action={action || undefined}
      data-reached={reached}
      data-fired={fired ?? undefined}
      data-rule={line.id || undefined}
      style={{ "--depth": Math.max(0, line.depth - 1) } as CSSProperties}
    >
      <th scope={heading ? "rowgroup" : "row"} colSpan={heading ? stocks.length + 1 : undefined}>
        {line.text}
      </th>
      {heading
        ? null
        : stocks.map((stock) => {
            const id = stock.stock_id;
            const mark = marks.find((candidate) => candidate.stockId === id);
            const order = orders.find((candidate) => candidate.stockId === id);
            return (
              <td
                key={id}
                data-stock={id}
                data-mark={mark?.mark}
                data-fired={mark?.fired ?? order?.order.side}
                data-empty={!order && (!mark || (mark.mark === "skip" && !mark.detail)) ? "" : undefined}
              >
                {mark ? <MarkText mark={mark} /> : order ? <OrderText order={order} /> : null}
              </td>
            );
          })}
    </tr>
  );
}

/** 一檔在一條規則上的結果：符號加上依據；後端沒有寫依據時補上「成立／不成立」。 */
function MarkText({ mark }: { mark: PseudocodeMark }) {
  const label = MARK_LABEL[mark.mark];
  return (
    <>
      <span className={styles.glyph} role="img" aria-label={`${mark.stockId}：${label}`} data-fired={mark.fired ?? undefined}>
        {MARK_GLYPH[mark.mark]}
      </span>
      {mark.detail ? <span>{mark.detail}</span> : mark.mark === "skip" ? null : <span aria-hidden="true">{label}</span>}
    </>
  );
}

/** 動作行實際成交的委託；金額不寫在這裡，倍率才不會和帳戶數字對不起來。 */
function OrderText({ order: { order } }: { order: PseudocodeOrder }) {
  return (
    <span className={styles.order}>
      {order.side === "buy" ? "買進" : "賣出"} {formatShares(order.shares)} 股，每股 {formatNumber(order.price)}
    </span>
  );
}

interface StockFilterProps {
  stocks: string[];
  value: string;
  onChange: (value: string) => void;
}

/** 股票篩選（全部／各檔）：只影響虛擬碼的欄位與淡色判斷。 */
export function StockFilter({ stocks, value, onChange }: StockFilterProps) {
  const options = [{ value: ALL_STOCKS, label: "全部" }, ...stocks.map((id) => ({ value: id, label: id }))];
  return <Segmented label="股票篩選" options={options} value={value} onChange={onChange} />;
}
