import type { StrategyLevel } from "@/lib/api/strategy-types";
import { formatNumber, formatPercent } from "@/lib/format";
import { buildLadder, levelEffect, nextLevels } from "@/lib/levels";

import styles from "./PriceLadder.module.css";

interface PriceLadderProps {
  stockId: string;
  levels: readonly StrategyLevel[];
  /** 目前價格；沒有行情時為 null，只列價位不算距離。 */
  price: number | null;
  /** 目前價格那一列的名稱（現價、開盤）。 */
  priceLabel: string;
  /** 只列接下來會改變決定的價位（首頁用）。 */
  nextOnly?: boolean;
}

/**
 * 關鍵價位：像五檔報價一樣由高到低排列，現價夾在中間，
 * 一眼看出再漲或再跌多少會發生什麼事。
 */
export function PriceLadder({ stockId, levels, price, priceLabel, nextOnly = false }: PriceLadderProps) {
  const rows = buildLadder(nextOnly ? nextLevels(levels, price) : levels, price);
  if (levels.length === 0) return null;
  return (
    <div className={styles.wrap}>
      <table className={styles.ladder}>
        <caption className="visually-hidden">{stockId} 關鍵價位</caption>
        <thead className="visually-hidden">
          <tr>
            <th scope="col">價位</th>
            <th scope="col">距離</th>
            <th scope="col">到了會怎樣</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) =>
            row.kind === "price" ? (
              <tr key="price" className={styles.current}>
                <td className={`${styles.price} num`}>{formatNumber(row.price)}</td>
                <td className={styles.distance} />
                <td className={styles.what}>{priceLabel}</td>
              </tr>
            ) : (
              <tr key={row.level.id} data-effect={levelEffect(row.level)}>
                <td className={`${styles.price} num`}>{formatNumber(row.level.price)}</td>
                <td className={`${styles.distance} num`}>{row.distance === null ? "" : formatPercent(row.distance, 1)}</td>
                <td className={styles.what}>
                  <b>{row.level.label}</b>
                  <span>{row.level.note}</span>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
