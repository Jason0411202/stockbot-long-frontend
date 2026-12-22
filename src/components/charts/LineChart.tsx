"use client";

import { useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { useElementWidth } from "@/hooks/useElementWidth";
import { linePath, areaPath, nearestIndex, spreadLabels } from "@/lib/chart/path";
import { linearScale, linearTicks, logScale, logTicks, niceDomain, valueDomain, type ScaleKind } from "@/lib/chart/scale";
import { textWidth } from "@/lib/chart/text";
import { timeTicks } from "@/lib/chart/time";
import { dateMs } from "@/lib/dates";
import type { TradeMarker } from "@/lib/trade-markers";

import styles from "./LineChart.module.css";

/** 一條線；values 與 dates 等長，null 代表那天沒有資料（線會斷開）。 */
export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: readonly (number | null)[];
  dash?: boolean;
  /** 在線與 0 之間鋪一層淡色。 */
  area?: boolean;
  /** 次要的線畫細一點，也不標線尾。 */
  minor?: boolean;
}

/** 水平參考線（停利線、均價）。 */
export interface ChartReference {
  key: string;
  label: string;
  value: number;
}

interface LineChartProps {
  /** 圖表的無障礙名稱。 */
  label: string;
  /** 由舊到新的日期（YYYY-MM-DD）。 */
  dates: readonly string[];
  series: readonly ChartSeries[];
  height: number;
  kind?: ScaleKind;
  /** 數值軸一定包含 0，並把 0 畫成較深的基準線。 */
  zero?: boolean;
  /** 提示框的完整數值。 */
  format: (value: number) => string;
  /** 座標軸的精簡數值。 */
  formatTick: (value: number) => string;
  /** 線尾標籤與圖例的數值；省略時和座標軸相同。 */
  formatEnd?: (value: number) => string;
  references?: readonly ChartReference[];
  /** 買賣標記：買進在價格下方、賣出在價格上方。 */
  markers?: readonly TradeMarker[];
  /** 由外部控制的游標（多張圖同步時使用）；省略時由圖表自己管理。 */
  cursor?: number | null;
  onCursor?: (index: number | null) => void;
  /** 提示框底部的補充內容（例如當天的買賣）。 */
  detail?: (index: number) => ReactNode;
  /** 左側刻度與右側線尾標籤至少留這麼寬，讓上下多張圖的時間軸對齊。 */
  minGutter?: { left: number; right: number };
}

const NO_REFERENCES: readonly ChartReference[] = [];
const NO_MARKERS: readonly TradeMarker[] = [];
const NO_GUTTER = { left: 0, right: 0 };

const AXIS_FONT = 12;
const LABEL_FONT = 13;
const TOP = 12;
const BOTTOM = 26;
const LABEL_GAP = 18;
/** 夠寬才在線尾直接標名稱與數值；窄螢幕改放在圖表上方。 */
const DIRECT_LABEL_WIDTH = 600;
/** 指標和標記的距離在這個範圍內時，游標吸附到有買賣的那一天。 */
const SNAP_X = 9;
const SNAP_Y = 22;

/** 最後一個有值的位置；整條線都沒有資料時為 −1。 */
function lastValueIndex(values: readonly (number | null)[]): number {
  for (let i = values.length - 1; i >= 0; i -= 1) if (values[i] !== null) return i;
  return -1;
}

/**
 * 時間序列折線圖。滑鼠移動、觸控拖曳或鍵盤左右鍵都能逐日讀值；
 * 鍵盤與讀屏以滑桿（slider）的方式操作，aria-valuetext 就是游標那天的內容。
 */
export function LineChart({
  label,
  dates,
  series,
  height,
  kind = "linear",
  zero = false,
  format,
  formatTick,
  formatEnd = formatTick,
  references = NO_REFERENCES,
  markers = NO_MARKERS,
  cursor: controlledCursor,
  onCursor,
  detail,
  minGutter = NO_GUTTER,
}: LineChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [ownCursor, setOwnCursor] = useState<number | null>(null);
  // 多張圖同步時，只有正在操作的那一張在提示框裡顯示日期。
  const [active, setActive] = useState(false);
  const cursor = controlledCursor === undefined ? ownCursor : controlledCursor;
  const setCursor = onCursor ?? setOwnCursor;
  const last = dates.length - 1;

  const direct = width >= DIRECT_LABEL_WIDTH;

  // 座標換算：只在資料或尺寸改變時重算，游標移動不受影響。
  const layout = useMemo(() => {
    const values: number[] = [];
    for (const item of series) for (const value of item.values) if (value !== null) values.push(value);
    for (const marker of markers) values.push(marker.value);
    const extent = valueDomain(values, {
      kind,
      include: [...references.map((reference) => reference.value), ...(zero && kind === "linear" ? [0] : [])],
    });
    if (width === 0 || extent === null || dates.length === 0) return null;

    const plotHeight = height - TOP - BOTTOM;
    const tickCount = Math.max(3, Math.round(plotHeight / 62));
    const domain = kind === "log" ? extent : niceDomain(extent, tickCount);
    const ticks = kind === "log" ? logTicks(domain, tickCount) : linearTicks(domain, tickCount);
    const left = Math.max(minGutter.left, ...ticks.map((tick) => textWidth(formatTick(tick), AXIS_FONT) + 10));

    const scale = (kind === "log" ? logScale : linearScale)(domain, [TOP + plotHeight, TOP]);
    /** 數值的縱向位置；沒有資料，或對數軸畫不出來的 0 與負數為 null。 */
    const y = (value: number | null) => (value === null || (kind === "log" && value <= 0) ? null : scale(value));
    const ends = series.flatMap((item) => {
      const index = item.minor ? -1 : lastValueIndex(item.values);
      const value = index === -1 ? null : item.values[index];
      const at = y(value);
      return value === null || at === null ? [] : [{ item, index, value, y: at }];
    });
    const endTexts = [
      ...ends.map(({ item, value }) => `${item.label} ${formatEnd(value)}`),
      ...references.map((reference) => `${reference.label} ${format(reference.value)}`),
    ];
    const gutter = direct ? Math.max(minGutter.right, ...endTexts.map((text) => textWidth(text, LABEL_FONT) + 24)) : 10;
    const right = width - gutter;

    const start = dateMs(dates[0]);
    const end = dateMs(dates[last]);
    const x = linearScale([start, end], [left + 4, right - 4]);
    const xs = dates.map((date) => x(dateMs(date)));

    const slots = [
      ...ends.map((end) => ({ key: end.item.key, y: end.y })),
      ...references.map((reference) => ({ key: reference.key, y: scale(reference.value) })),
    ];
    return {
      left,
      right,
      bottom: TOP + plotHeight,
      ticks,
      dateTicks: timeTicks(dates[0], dates[last], Math.max(2, Math.floor((right - left) / 78))),
      x,
      y,
      scale,
      xs,
      ends,
      labelYs: spreadLabels(slots, LABEL_GAP, TOP + 4, TOP + plotHeight - 4),
      baseline: scale(Math.min(Math.max(0, domain[0]), domain[1])),
    };
  }, [width, height, dates, last, series, markers, references, kind, zero, direct, format, formatTick, formatEnd, minGutter.left, minGutter.right]);

  // 靜態圖層：格線、線條、標記與線尾標籤。
  const plot = useMemo(() => {
    if (!layout) return null;
    const { left, right, bottom, ticks, dateTicks, x, y, scale, xs, ends, labelYs, baseline } = layout;
    return (
      <>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className={styles.grid} data-zero={tick === 0 || undefined} x1={left} x2={right} y1={scale(tick)} y2={scale(tick)} />
            <text className={styles.tick} x={left - 8} y={scale(tick)} dy="0.34em" textAnchor="end">
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {dateTicks.map((tick) => {
          const tx = x(dateMs(tick.date));
          const half = textWidth(tick.label, AXIS_FONT) / 2;
          if (tx - half < left - 6 || tx + half > (direct ? right + half : right + 6)) return null;
          return (
            <g key={tick.date}>
              <line className={styles.dateTick} x1={tx} x2={tx} y1={bottom} y2={bottom + 5} />
              <text className={styles.tick} x={tx} y={bottom + 19} textAnchor="middle">
                {tick.label}
              </text>
            </g>
          );
        })}
        <line className={styles.axis} x1={left} x2={right} y1={bottom} y2={bottom} />

        {series.map((item) =>
          item.area ? (
            <path
              key={`${item.key}-area`}
              d={areaPath(xs, item.values.map(y), baseline)}
              fill={item.color}
              fillOpacity={0.11}
            />
          ) : null,
        )}
        {references.map((reference) => (
          <line key={reference.key} className={styles.reference} x1={left} x2={right} y1={scale(reference.value)} y2={scale(reference.value)} />
        ))}
        {/* 主要的線最後畫，疊在輔助線上面。 */}
        {[...series].reverse().map((item) => (
          <path
            key={item.key}
            className={styles.line}
            d={linePath(xs, item.values.map(y))}
            stroke={item.color}
            strokeWidth={item.dash || item.minor ? 1.5 : 2}
            strokeDasharray={item.dash ? "5 4" : undefined}
          />
        ))}
        {markers.map((marker) => (
          <path
            key={`${marker.index}-${marker.side}`}
            className={styles.marker}
            data-side={marker.side}
            data-hollow={marker.hollow || undefined}
            d={markerPath(xs[marker.index], scale(marker.value), marker.side, marker.size)}
          />
        ))}

        {direct
          ? ends.map(({ item, index, value, y: endY }) => {
              const labelY = labelYs.get(item.key) ?? endY;
              return (
                <g key={item.key}>
                  <circle className={styles.dot} cx={xs[index]} cy={endY} r={4} fill={item.color} />
                  <path className={styles.leader} d={`M${right + 2},${endY}L${right + 10},${labelY}`} stroke={item.color} />
                  <text className={styles.endLabel} x={right + 14} y={labelY} dy="0.34em">
                    {item.label} <tspan className={styles.endValue}>{formatEnd(value)}</tspan>
                  </text>
                </g>
              );
            })
          : null}
        {direct
          ? references.map((reference) => (
              <text key={reference.key} className={styles.endLabel} x={right + 14} y={labelYs.get(reference.key)} dy="0.34em">
                {reference.label} <tspan className={styles.endValue}>{format(reference.value)}</tspan>
              </text>
            ))
          : null}
      </>
    );
  }, [layout, series, markers, references, direct, format, formatTick, formatEnd]);

  /** 游標位置：在標記附近時吸附到有買賣的那一天，其餘取最近的日期。 */
  const indexAt = (event: PointerEvent<HTMLDivElement>): number | null => {
    if (!layout) return null;
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let best: { index: number; distance: number } | null = null;
    for (const marker of markers) {
      const dx = Math.abs(layout.xs[marker.index] - px);
      const dy = Math.abs(layout.scale(marker.value) - py);
      if (dx <= SNAP_X && dy <= SNAP_Y && (best === null || dx < best.distance)) best = { index: marker.index, distance: dx };
    }
    return best ? best.index : nearestIndex(layout.xs, px);
  };

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const index = indexAt(event);
    if (index === null) return;
    setActive(true);
    if (index !== cursor) setCursor(index);
  };
  const clear = () => {
    setActive(false);
    setCursor(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = cursor ?? last;
    const page = Math.max(1, Math.round(dates.length / 12));
    const next: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      PageDown: current - page,
      PageUp: current + page,
      Home: 0,
      End: last,
    };
    if (event.key === "Escape") return clear();
    if (!(event.key in next)) return;
    event.preventDefault();
    setActive(true);
    setCursor(Math.min(Math.max(next[event.key], 0), last));
  };

  const shown = cursor !== null && cursor >= 0 && cursor <= last ? cursor : null;
  const readAt = shown ?? last;
  const valueText =
    last >= 0
      ? `${dates[readAt]}，${series
          .map((item) => `${item.label} ${item.values[readAt] === null ? "沒有資料" : format(item.values[readAt] as number)}`)
          .join("，")}`
      : "沒有資料";

  return (
    <div className={styles.wrap}>
      {!direct && width > 0 ? <Legend series={series} references={references} formatEnd={formatEnd} /> : null}
      <div
        ref={ref}
        className={styles.chart}
        style={{ height }}
        role="slider"
        tabIndex={0}
        aria-label={`${label}，左右鍵逐日查看`}
        aria-valuemin={0}
        aria-valuemax={Math.max(last, 0)}
        aria-valuenow={Math.max(readAt, 0)}
        aria-valuetext={valueText}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        data-chart=""
        onPointerLeave={(event) => {
          // 觸控放開手指也會觸發 leave，這時要讓提示框留著，點別處才收起來。
          if (event.pointerType === "mouse") clear();
        }}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          // 焦點移到另一張同步的圖時，游標位置由那張圖接手。
          if (event.relatedTarget instanceof HTMLElement && event.relatedTarget.closest("[data-chart]")) setActive(false);
          else clear();
        }}
      >
        {layout ? (
          <svg width={width} height={height} aria-hidden="true" focusable="false">
            {plot}
            {shown !== null ? (
              <g>
                <line className={styles.crosshair} x1={layout.xs[shown]} x2={layout.xs[shown]} y1={TOP - 4} y2={layout.bottom} />
                {series.map((item) => {
                  const y = layout.y(item.values[shown]);
                  return y === null ? null : (
                    <circle key={item.key} className={styles.dot} cx={layout.xs[shown]} cy={y} r={4.5} fill={item.color} />
                  );
                })}
              </g>
            ) : null}
          </svg>
        ) : null}
        {layout && shown !== null ? (
          <Tooltip
            x={layout.xs[shown]}
            width={width}
            date={dates[shown]}
            full={active || controlledCursor === undefined}
            series={series}
            index={shown}
            format={format}
            extra={detail?.(shown)}
          />
        ) : null}
      </div>
    </div>
  );
}

/** 三角形標記：買進在價格下方朝上、賣出在價格上方朝下，尖端指著成交價，不蓋住價格線。 */
function markerPath(x: number, y: number, side: "buy" | "sell", size: number): string {
  const half = size / 2;
  const tip = side === "buy" ? y + 3 : y - 3;
  const base = side === "buy" ? tip + size * 0.92 : tip - size * 0.92;
  return `M${x.toFixed(1)},${tip.toFixed(1)}L${(x + half).toFixed(1)},${base.toFixed(1)}L${(x - half).toFixed(1)},${base.toFixed(1)}Z`;
}

/** 窄螢幕的圖例：名稱與最新數值排在圖表上方。 */
function Legend({
  series,
  references,
  formatEnd,
}: Pick<LineChartProps, "series"> & { references: readonly ChartReference[]; formatEnd: (value: number) => string }) {
  return (
    <ul className={styles.legend}>
      {series.map((item) => {
        const index = lastValueIndex(item.values);
        return (
          <li key={item.key}>
            <LineKey color={item.color} dash={item.dash} />
            {item.label}
            {index >= 0 && !item.minor ? <b>{formatEnd(item.values[index] as number)}</b> : null}
          </li>
        );
      })}
      {references.map((reference) => (
        <li key={reference.key}>
          <LineKey color="var(--color-muted)" dash />
          {reference.label}
        </li>
      ))}
    </ul>
  );
}

/** 圖例與提示框裡代表一條線的小線段。 */
export function LineKey({ color, dash }: { color: string; dash?: boolean }) {
  return (
    <svg className={styles.key} width="16" height="10" aria-hidden="true">
      <line x1="0" x2="16" y1="5" y2="5" stroke={color} strokeWidth="2.5" strokeDasharray={dash ? "4 2.5" : undefined} />
    </svg>
  );
}

interface TooltipProps {
  x: number;
  width: number;
  date: string;
  /** 是否顯示日期；同步的其他圖只顯示數值。 */
  full: boolean;
  series: readonly ChartSeries[];
  index: number;
  format: (value: number) => string;
  extra?: ReactNode;
}

/** 游標旁的提示框：優先放右邊，放不下就放左邊，兩邊都不夠時貼齊邊緣。 */
function Tooltip({ x, width, date, full, series, index, format, extra }: TooltipProps) {
  const rows = series.map((item) => {
    const value = item.values[index];
    return { item, text: value === null || value === undefined ? "—" : format(value) };
  });
  const content = Math.max(
    full ? textWidth(date, 13) : 0,
    ...rows.map(({ item, text }) => 24 + textWidth(item.label, 13) + 20 + textWidth(text, 14)),
  );
  const boxWidth = Math.min(Math.max(content + 26, extra ? 218 : 0), width);
  const gap = 14;
  const left = x + gap + boxWidth <= width ? x + gap : x - gap - boxWidth >= 0 ? x - gap - boxWidth : x < width / 2 ? width - boxWidth : 0;
  return (
    <div className={styles.tooltip} style={{ left, width: boxWidth }}>
      {full ? <p className={`${styles.tooltipDate} num`}>{date}</p> : null}
      <dl>
        {rows.map(({ item, text }) => (
          <div key={item.key}>
            <dt>
              <LineKey color={item.color} dash={item.dash} />
              {item.label}
            </dt>
            <dd className="num">{text}</dd>
          </div>
        ))}
      </dl>
      {extra ? <div className={styles.tooltipExtra}>{extra}</div> : null}
    </div>
  );
}
