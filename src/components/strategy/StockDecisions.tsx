"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { RegimeTag } from "@/components/ui/Seal";
import type { StrategyMonitorStock } from "@/lib/api/strategy-types";
import { formatNumber } from "@/lib/format";
import { splitHeadline, stripRegimePrefix } from "@/lib/strategy-path";

import { OrderChip } from "./OrderChip";
import { PriceLadder } from "./PriceLadder";
import styles from "./StockDecisions.module.css";

interface StockDecisionsProps {
  stocks: readonly StrategyMonitorStock[];
  /** 股票代號 → 名稱；還沒載入時只顯示代號。 */
  names: ReadonlyMap<string, string>;
  /** 各檔目前的價格；省略時以決策當時的開盤價當作階梯的基準。 */
  prices?: ReadonlyMap<string, number>;
  /** 只列接下來會改變決定的價位（首頁用）。 */
  brief?: boolean;
  /** 每檔底部的操作。 */
  footer?: (stock: StrategyMonitorStock) => ReactNode;
}

/** 並排列出各檔的決策：多空、成交委託、一句話原因，以及接下來的關鍵價位。 */
export function StockDecisions({ stocks, names, prices, brief, footer }: StockDecisionsProps) {
  return (
    <div className={styles.grid}>
      {stocks.map((stock) => {
        const id = stock.stock_id;
        const name = names.get(id);
        const { lead, rest } = splitHeadline(stripRegimePrefix(stock.headline));
        const quote = prices?.get(id);
        const open = stock.decision_price !== null && stock.decision_price > 0 ? stock.decision_price : null;
        const levels = stock.levels ?? [];
        return (
          <article key={id} className={styles.stock} aria-label={`${id} 決策`}>
            <header className={styles.head}>
              <h3>
                <Link href={`/stocks/${id}`}>
                  {id}
                  {name ? <span>{name}</span> : null}
                </Link>
              </h3>
              <RegimeTag bull={stock.status === "evaluated" ? stock.bull : null} />
            </header>
            {stock.order ? <OrderChip order={stock.order} /> : null}
            <p className={styles.headline}>
              {lead ? <b>{lead}</b> : null}
              {rest}
            </p>
            {levels.length > 0 ? (
              <PriceLadder stockId={id} levels={levels} price={quote ?? open} priceLabel={quote ? "現價" : "開盤"} nextOnly={brief} />
            ) : (
              <p className={styles.price}>開盤 {formatNumber(open)}</p>
            )}
            {footer ? <div className={styles.footer}>{footer(stock)}</div> : null}
          </article>
        );
      })}
    </div>
  );
}
