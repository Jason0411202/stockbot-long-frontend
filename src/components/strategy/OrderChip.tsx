"use client";

import { useMoney } from "@/hooks/useMoney";
import type { StrategyOrder } from "@/lib/api/strategy-types";
import { formatNumber, formatShares } from "@/lib/format";

import styles from "./OrderChip.module.css";

/** 成交委託：買進紅、賣出綠（台股慣例），金額套用全站倍率。 */
export function OrderChip({ order }: { order: StrategyOrder }) {
  const money = useMoney();
  return (
    <div className={styles.order} data-side={order.side}>
      <span>
        {order.side === "buy" ? "買進" : "賣出"} <b>{formatShares(order.shares)}</b> 股
      </span>
      <span>
        @ {formatNumber(order.price)} = {money.currency(order.amount)}
      </span>
    </div>
  );
}
