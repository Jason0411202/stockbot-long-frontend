"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { LineChart, type ChartSeries } from "@/components/charts/LineChart";
import { ChartSkeleton, LoadError, MessageState } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/Segmented";
import { Cell } from "@/components/ui/Sheet";
import { useMoney } from "@/hooks/useMoney";
import { useRangedHistory } from "@/hooks/useRangedHistory";
import { formatAmount, formatCompactAmount } from "@/lib/format";
import { equitySeries } from "@/lib/overview";
import type { TimeRange } from "@/lib/ranges";

import styles from "./Overview.module.css";

const RANGES = [
  { value: "3m", label: "3個月" },
  { value: "1y", label: "1年" },
  { value: "3y", label: "3年" },
  { value: "all", label: "全部" },
] as const satisfies readonly { value: TimeRange; label: string }[];

const HEIGHT = 312;
const format = (value: number) => formatAmount(value);
const formatTick = (value: number) => formatCompactAmount(value);

/** 首頁的資產走勢：策略對照買進持有；看全期時加上投入本金作為起點。 */
export function EquityChart() {
  const { scale } = useMoney();
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("all");
  const { points, error, isValidating, refresh } = useRangedHistory(range);

  const chart = useMemo(() => {
    if (!points || points.length < 2) return null;
    const { dates, strategy, benchmark, invested } = equitySeries(points, scale);
    const series: ChartSeries[] = [
      { key: "strategy", label: "策略", color: "var(--chart-strategy)", values: strategy },
      { key: "benchmark", label: "買進持有", color: "var(--chart-benchmark)", values: benchmark },
    ];
    if (range === "all") series.push({ key: "invested", label: "投入本金", color: "var(--chart-capital)", values: invested, dash: true });
    return { dates, series };
  }, [points, scale, range]);

  return (
    <Cell
      id="equity"
      span={8}
      title="資產走勢"
      meta="元"
      actions={<Segmented label="時間範圍" options={RANGES} value={range} onChange={setRange} />}
    >
      {chart ? (
        <LineChart
          label="策略與買進持有的資產走勢"
          dates={chart.dates}
          series={chart.series}
          height={HEIGHT}
          zero={range === "all"}
          format={format}
          formatTick={formatTick}
        />
      ) : error && !points ? (
        <LoadError title="無法載入資產走勢" busy={isValidating} onRetry={refresh} />
      ) : points ? (
        <MessageState title="還沒有足夠的走勢資料" description="系統累積兩個交易日以上的紀錄後，這裡就會畫出走勢。" />
      ) : (
        <ChartSkeleton height={HEIGHT} />
      )}
      <p className={styles.more}>
        <Link href="/performance">看跌幅、持股比例等完整走勢</Link>
      </p>
    </Cell>
  );
}
