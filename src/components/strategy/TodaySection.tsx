"use client";

import Link from "next/link";

import { MessageState } from "@/components/ui/feedback";
import { useAmountScale } from "@/contexts/AmountScaleContext";
import type {
  StrategyAccount,
  StrategyMonitorStock,
  StrategyOrder,
} from "@/lib/api/strategy-types";
import { formatCurrency, formatNumber, formatShares } from "@/lib/format";
import { splitHeadline, stripRegimePrefix } from "@/lib/strategy-path";

import styles from "./TodaySection.module.css";

interface TodayContentProps {
  account: StrategyAccount;
  stocks: StrategyMonitorStock[];
  /** 按下卡片的「逐條檢視」：把虛擬碼篩選到該檔並跳到虛擬碼區。 */
  onInspect: (stockId: string) => void;
}

/** 「今天做了什麼」內容：帳戶總覽列加上每檔一張的決策卡片。 */
export function TodayContent({ account, stocks, onInspect }: TodayContentProps) {
  return (
    <>
      <AccountStrip account={account} />
      {stocks.length === 0 ? (
        <MessageState title="這天沒有股票資料" />
      ) : (
        <div className={styles.cards}>
          {stocks.map((stock) => (
            <StockCard key={stock.stock_id} stock={stock} onInspect={onInspect} />
          ))}
        </div>
      )}
    </>
  );
}

/** 帳戶總覽：開盤資產、現金（決策前 → 後）與決策後持股市值；金額套用全域顯示倍率。 */
function AccountStrip({ account }: { account: StrategyAccount }) {
  const { scale } = useAmountScale();
  return (
    <dl className={styles.account} aria-label="帳戶總覽">
      <div>
        <dt>開盤資產</dt>
        <dd className="num">{formatCurrency(account.equity, scale)}</dd>
      </div>
      <div>
        <dt>現金</dt>
        <dd className="num">
          {formatCurrency(account.cash_before, scale)}
          <span className={styles.arrow} aria-label="變成">
            →
          </span>
          {formatCurrency(account.cash_after, scale)}
        </dd>
      </div>
      <div>
        <dt>持股市值（決策後）</dt>
        <dd className="num">{formatCurrency(account.holding_value_after, scale)}</dd>
      </div>
    </dl>
  );
}

/** 單檔決策卡：股票代號、市況標籤、開盤價、成交委託（若有）與後端組好的一句話結論。 */
function StockCard({
  stock,
  onInspect,
}: {
  stock: StrategyMonitorStock;
  onInspect: (stockId: string) => void;
}) {
  const evaluated = stock.status === "evaluated";
  const price = stock.decision_price !== null && stock.decision_price > 0 ? formatNumber(stock.decision_price) : "—";
  const { lead, rest } = splitHeadline(stripRegimePrefix(stock.headline));
  return (
    <article className={styles.card} aria-label={`${stock.stock_id} 決策`} data-has-order={stock.order ? "true" : undefined}>
      <header className={styles.cardHead}>
        <Link href={`/stocks/${stock.stock_id}`} className={`${styles.cardId} num`}>
          {stock.stock_id}
        </Link>
        <span className={styles.regime} data-regime={evaluated ? (stock.bull ? "bull" : "bear") : "none"}>
          {evaluated ? (stock.bull ? "🐂 多頭" : "🐻 空頭") : "無法評估"}
        </span>
        <span className={styles.price}>
          開盤 <b className="num">{price}</b>
        </span>
      </header>
      {stock.order ? <OrderChip order={stock.order} /> : null}
      <p className={styles.headline}>
        {lead ? <b>{lead}</b> : null}
        {rest}
      </p>
      <button type="button" className={styles.inspect} onClick={() => onInspect(stock.stock_id)}>
        逐條檢視這一檔 ↓
      </button>
    </article>
  );
}

/** 成交委託：買進（紅）／賣出（綠）依台股慣例上色，金額套用全域顯示倍率。 */
function OrderChip({ order }: { order: StrategyOrder }) {
  const { scale } = useAmountScale();
  return (
    <div className={styles.order} data-side={order.side}>
      <span>
        {order.side === "buy" ? "買進" : "賣出"} <b className="num">{formatShares(order.shares)}</b> 股
      </span>
      <span className="num">
        @ {formatNumber(order.price)} = {formatCurrency(order.amount, scale)}
      </span>
    </div>
  );
}
