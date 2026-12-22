"use client";

import { useMoney } from "@/hooks/useMoney";
import type { ArmMetrics, BacktestPerformance } from "@/lib/api/types";
import { formatMultiple, formatNumber, formatRatioPercent } from "@/lib/format";

import styles from "./ComparisonTable.module.css";

interface MetricRow {
  key: string;
  label: string;
  hint?: string;
  pick: (arm: ArmMetrics) => number | null;
  format: (value: number | null) => string;
  /** 沒有好壞之分的項目（持股比例）不標示較佳的一方。 */
  neutral?: boolean;
}

interface ComparisonTableProps {
  backtest: BacktestPerformance;
  /** 首頁只列主要項目。 */
  brief?: boolean;
}

/** 策略與買進持有的對照表：每一列較好的一方用粗體。所有項目都是數值越大越好（跌幅以負數表示）。 */
export function ComparisonTable({ backtest, brief = false }: ComparisonTableProps) {
  const money = useMoney();
  const rows: MetricRow[] = [
    { key: "multiple", label: "本金變成", pick: (arm) => arm.multiple, format: formatMultiple },
    { key: "mwr", label: "年化報酬率", pick: (arm) => arm.mwr, format: (value) => formatRatioPercent(value) },
    { key: "drawdown", label: "最大跌幅", hint: "從歷史高點算", pick: (arm) => arm.max_drawdown, format: (value) => formatRatioPercent(value) },
    { key: "calmar", label: "報酬跌幅比", hint: "年化報酬 ÷ 最大跌幅", pick: (arm) => arm.calmar, format: (value) => formatNumber(value) },
    ...(brief
      ? []
      : [
          { key: "equity", label: "期末資產", hint: "元", pick: (arm: ArmMetrics) => arm.final_equity, format: (value: number | null) => money.amount(value) },
          { key: "exposure", label: "平均持股比例", hint: "其餘是現金", pick: (arm: ArmMetrics) => arm.avg_exposure, format: (value: number | null) => formatRatioPercent(value), neutral: true },
        ]),
  ];

  return (
    <table className={styles.table}>
      <caption className="visually-hidden">策略與買進持有的績效對照</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">
            <i className={styles.key} data-arm="strategy" aria-hidden="true" />
            策略
          </th>
          <th scope="col">
            <i className={styles.key} data-arm="benchmark" aria-hidden="true" />
            買進持有
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const strategy = row.pick(backtest.strategy);
          const benchmark = row.pick(backtest.buy_hold);
          const comparable = !row.neutral && strategy !== null && benchmark !== null && strategy !== benchmark;
          return (
            <tr key={row.key}>
              <th scope="row">
                {row.label}
                {row.hint ? <small>{row.hint}</small> : null}
              </th>
              <td className="num" data-better={(comparable && strategy > benchmark) || undefined}>
                {row.format(strategy)}
              </td>
              <td className="num" data-better={(comparable && benchmark > strategy) || undefined}>
                {row.format(benchmark)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
