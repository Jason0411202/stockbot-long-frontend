"use client";

import { useMemo, useState, type MouseEvent } from "react";

import { useElementWidth } from "@/hooks/useElementWidth";
import { linearScale, linearTicks, niceDomain, valueDomain } from "@/lib/chart/scale";
import { textWidth } from "@/lib/chart/text";

import styles from "./ColumnChart.module.css";

/** 一根柱子；正負值以紅綠區分賺賠。 */
export interface Column {
  key: string;
  value: number;
  /** 提示框內容。 */
  title: string;
  text: string;
  /** 柱子下方的座標標籤；只有年份交界需要標。 */
  tick?: string;
}

interface ColumnChartProps {
  /** 讀屏用的內容摘要；逐筆數字由旁邊的表格提供。 */
  label: string;
  columns: readonly Column[];
  height: number;
  formatTick: (value: number) => string;
  /** 被選到的柱子（和表格連動）。 */
  activeKey?: string | null;
  onSelect?: (key: string) => void;
}

const AXIS_FONT = 12;
const TOP = 10;
const BOTTOM = 24;

/** 以 0 為基準上下展開的柱狀圖：一次看出賺賠次數與大小。 */
export function ColumnChart({ label, columns, height, formatTick, activeKey, onSelect }: ColumnChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const layout = useMemo(() => {
    const extent = valueDomain(columns.map((column) => column.value), { kind: "linear", include: [0] });
    if (width === 0 || extent === null) return null;
    const tickCount = Math.max(3, Math.round((height - TOP - BOTTOM) / 50));
    const domain = niceDomain(extent, tickCount);
    const ticks = linearTicks(domain, tickCount);
    const left = Math.max(...ticks.map((tick) => textWidth(formatTick(tick), AXIS_FONT))) + 10;
    const slot = (width - left) / columns.length;
    const bar = Math.max(3, Math.min(24, slot - 3));
    // 座標標籤由左往右放，會碰到前一個的就不畫。
    let free = left;
    const labels = columns.flatMap(({ key, tick }, index) => {
      const x = left + slot * index + 2;
      if (!tick || x < free) return [];
      free = x + textWidth(tick, AXIS_FONT) + 10;
      return [{ key, tick, x }];
    });
    return { ticks, left, slot, bar, labels, y: linearScale(domain, [height - BOTTOM, TOP]) };
  }, [columns, width, height, formatTick]);

  const indexAt = (event: MouseEvent<HTMLDivElement>) => {
    if (!layout) return null;
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - layout.left;
    const index = Math.floor(x / layout.slot);
    return index >= 0 && index < columns.length ? index : null;
  };

  const shown = hover === null ? null : columns[hover];
  const center = layout && hover !== null ? layout.left + layout.slot * (hover + 0.5) : 0;
  const boxWidth = shown ? Math.min(width, Math.max(textWidth(shown.title, 13), textWidth(shown.text, 14)) + 28) : 0;

  return (
    <div
      ref={ref}
      className={styles.chart}
      style={{ height }}
      role="img"
      aria-label={label}
      data-clickable={onSelect ? "" : undefined}
      onPointerMove={(event) => setHover(indexAt(event))}
      onPointerLeave={() => setHover(null)}
      onClick={(event) => {
        // 直接用點的位置判斷：觸控點一下不會先有移動事件。
        const index = indexAt(event);
        if (index !== null) onSelect?.(columns[index].key);
      }}
    >
      {layout ? (
        <svg width={width} height={height} aria-hidden="true">
          {layout.ticks.map((tick) => (
            <g key={tick}>
              <line className={styles.grid} data-zero={tick === 0 || undefined} x1={layout.left} x2={width} y1={layout.y(tick)} y2={layout.y(tick)} />
              <text className={styles.tick} x={layout.left - 8} y={layout.y(tick)} dy="0.34em" textAnchor="end">
                {formatTick(tick)}
              </text>
            </g>
          ))}
          {columns.map((column, index) => {
            const x = layout.left + layout.slot * index + (layout.slot - layout.bar) / 2;
            return (
              <path
                key={column.key}
                className={styles.bar}
                data-trend={column.value >= 0 ? "profit" : "loss"}
                data-dim={(hover !== null && hover !== index) || (hover === null && activeKey && activeKey !== column.key) ? "" : undefined}
                d={barPath(x, layout.bar, layout.y(0), layout.y(column.value))}
              />
            );
          })}
          {layout.labels.map(({ key, tick, x }) => (
            <text key={key} className={styles.tick} x={x} y={height - 6}>
              {tick}
            </text>
          ))}
        </svg>
      ) : null}
      {shown ? (
        <div className={styles.tooltip} style={{ left: Math.min(Math.max(center - boxWidth / 2, 0), width - boxWidth), width: boxWidth }}>
          <p className="num">{shown.title}</p>
          <p className={`${styles.tooltipValue} num`}>{shown.text}</p>
        </div>
      ) : null}
    </div>
  );
}

/** 柱子：貼著基準線的一端平直，資料端是小圓角；太小的值至少留 1.5 像素。 */
function barPath(x: number, width: number, zero: number, end: number): string {
  const up = end <= zero;
  const size = Math.max(Math.abs(zero - end), 1.5);
  const radius = Math.min(2.5, size, width / 2);
  const tip = up ? zero - size : zero + size;
  const bend = up ? radius : -radius;
  return `M${x},${zero}V${tip + bend}Q${x},${tip} ${x + radius},${tip}H${x + width - radius}Q${x + width},${tip} ${x + width},${tip + bend}V${zero}Z`;
}
