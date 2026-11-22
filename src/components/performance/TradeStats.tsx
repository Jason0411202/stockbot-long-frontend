import { useAmountScale } from "@/contexts/AmountScaleContext";
import type { BacktestPerformance } from "@/lib/api/types";
import { formatCurrency, formatNumber } from "@/lib/format";

import styles from "./performance.module.css";

interface TradeStatsProps {
  backtest: BacktestPerformance;
}

/** 回測期的策略交易統計：買賣筆數、停利出場次數與期末現金。 */
export function TradeStats({ backtest }: TradeStatsProps) {
  const { scale } = useAmountScale();
  return (
    <dl className={styles.metricGrid}>
      <p className={styles.metricGroupLabel}>策略交易統計（回測期）</p>
      <Metric label="買入次數" value={formatNumber(backtest.buys, 0)} />
      <Metric label="賣出次數" value={formatNumber(backtest.sells, 0)} />
      <Metric label="停利出場" value={formatNumber(backtest.trail_sells, 0)} />
      <Metric label="期末現金尾巴" value={formatCurrency(backtest.final_cash, scale)} />
    </dl>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.metric}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
