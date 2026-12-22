"use client";

import { useMemo } from "react";

import { LineChart, type ChartReference, type ChartSeries } from "@/components/charts/LineChart";
import { MessageState } from "@/components/ui/feedback";
import { SideSeal } from "@/components/ui/Seal";
import type { StockHistoryPoint } from "@/lib/api/types";
import { formatNumber, formatShares } from "@/lib/format";
import { rangeStart, type TimeRange } from "@/lib/ranges";
import { movingAverage } from "@/lib/stock-stats";
import { tradeMarkers } from "@/lib/trade-markers";
import { ruleLabel, type Trade } from "@/lib/trades";

import styles from "./StockChart.module.css";

const HEIGHT = 380;
/** 最高價超過最低價這麼多倍時改用對數座標，否則早期的漲跌會被壓成一條平線。 */
const LOG_RATIO = 5;
const format = (value: number) => formatNumber(value);
const formatTick = (value: number) => formatNumber(value, Number.isInteger(value) ? 0 : 1);

interface StockChartProps {
  stockId: string;
  /** 全部收盤價（均線要用範圍以前的資料）。 */
  points: readonly StockHistoryPoint[];
  range: TimeRange;
  trades: readonly Trade[];
  openDates: ReadonlySet<string>;
  /** 牛熊均線的天數；查不到策略設定時不畫。 */
  maWindow: number | null;
  /** 停利線；沒有持股時不畫。 */
  stop?: number;
}

/** 收盤價走勢：疊上牛熊均線、停利線與買賣點；移到有買賣的那天會列出成交內容。 */
export function StockChart({ stockId, points, range, trades, openDates, maWindow, stop }: StockChartProps) {
  const chart = useMemo(() => {
    const start = points.length > 0 ? rangeStart(points[points.length - 1].date, range) : "";
    const first = Math.max(0, points.findIndex((point) => point.date >= start));
    const shown = points.slice(first);
    const dates = shown.map((point) => point.date);
    const series: ChartSeries[] = [{ key: "close", label: "收盤", color: "var(--color-ink)", values: shown.map((point) => point.price) }];
    if (maWindow) {
      const average = movingAverage(points, maWindow).slice(first);
      if (average.some((value) => value !== null)) {
        series.push({ key: "ma", label: `${maWindow} 日均線`, color: "var(--chart-benchmark)", values: average, minor: true });
      }
    }
    const prices = shown.map((point) => point.price).filter((price) => price > 0);
    const log = Math.max(...prices) / Math.min(...prices) > LOG_RATIO;
    return { dates, series, log, markers: tradeMarkers(dates, trades, openDates) };
  }, [points, range, trades, openDates, maWindow]);

  const references = useMemo<ChartReference[]>(() => (stop === undefined ? [] : [{ key: "stop", label: "停利線", value: stop }]), [stop]);

  const tradesByDate = useMemo(() => {
    const map = new Map<string, Trade[]>();
    for (const trade of trades) map.set(trade.date, [...(map.get(trade.date) ?? []), trade]);
    return map;
  }, [trades]);

  if (chart.dates.length < 2) {
    return <MessageState title="此區間資料不足" description="這段期間沒有足夠的收盤價，請選長一點的時間範圍。" />;
  }

  return (
    <>
      <LineChart
        label={`${stockId} 收盤價走勢`}
        dates={chart.dates}
        series={chart.series}
        height={HEIGHT}
        kind={chart.log ? "log" : "linear"}
        format={format}
        formatTick={formatTick}
        formatEnd={format}
        references={references}
        markers={chart.markers}
        detail={(index) => {
          const today = tradesByDate.get(chart.dates[index]);
          return today ? <TradeNotes trades={today} /> : null;
        }}
      />
      <ul className={styles.key}>
        <li>
          <Triangle side="buy" />
          買進（還持有）
        </li>
        <li>
          <Triangle side="buy" hollow />
          買進（已賣掉）
        </li>
        <li>
          <Triangle side="sell" />
          賣出
        </li>
        {maWindow ? <li className={styles.note}>灰線是分辨多空的 {maWindow} 日均線</li> : null}
        <li className={styles.note}>三角形越大，金額越大</li>
        {chart.log ? <li className={styles.note}>座標用對數刻度：漲跌幅度相同，高度就相同</li> : null}
      </ul>
    </>
  );
}

/** 提示框裡的成交內容。 */
function TradeNotes({ trades }: { trades: readonly Trade[] }) {
  return (
    <ul className={styles.notes}>
      {trades.map((trade) => (
        <li key={trade.side}>
          <SideSeal side={trade.side} />
          <span>
            <b className="num">
              {formatShares(trade.shares)} 股 × {formatNumber(trade.price)}
            </b>
            <span>{ruleLabel(trade.rule, trade.side)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Triangle({ side, hollow }: { side: "buy" | "sell"; hollow?: boolean }) {
  return (
    <svg className={styles.triangle} data-side={side} data-hollow={hollow || undefined} width="13" height="12" viewBox="0 0 13 12" aria-hidden="true">
      <path d={side === "buy" ? "M6.5 1.5 12 11H1Z" : "M6.5 10.5 1 1h11Z"} />
    </svg>
  );
}
