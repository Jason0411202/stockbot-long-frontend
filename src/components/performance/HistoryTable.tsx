"use client";

import { useState } from "react";

import table from "@/components/ui/Table.module.css";
import { useMoney } from "@/hooks/useMoney";
import type { PerformanceHistoryPoint } from "@/lib/api/types";
import { formatByUnit, monthEnds, type FamilySelection } from "@/lib/performance-series";

import styles from "./HistoryTable.module.css";

interface HistoryTableProps {
  points: readonly PerformanceHistoryPoint[];
  families: readonly FamilySelection[];
}

/** 走勢的表格版：每個月取最後一筆，欄位就是目前勾選的指標。 */
export function HistoryTable({ points, families }: HistoryTableProps) {
  const { scale } = useMoney();
  // 收合時不產生表格內容；全期有近百列。
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.details} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>用表格看各月的數字</summary>
      {open ? (
        <div className={styles.scroll} role="region" aria-label="各月最後一筆的績效數值" tabIndex={0}>
          <table className={table.table}>
            <thead>
              <tr>
                <td />
                {families.map(({ family, series }) => (
                  <th key={family.id} scope="colgroup" colSpan={series.length} className={styles.family}>
                    {family.title}
                  </th>
                ))}
              </tr>
              <tr>
                <th scope="col">日期</th>
                {families.flatMap(({ series }) =>
                  series.map((item) => (
                    <th key={item.key} scope="col" data-num="">
                      {item.label}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {monthEnds(points).map((point) => (
                <tr key={point.date}>
                  <th scope="row" className="num">
                    {point.date}
                  </th>
                  {families.flatMap(({ family, series }) =>
                    series.map((item) => (
                      <td key={item.key} data-num="">
                        {formatByUnit(item.accessor(point), family.unit, scale)}
                      </td>
                    )),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </details>
  );
}
