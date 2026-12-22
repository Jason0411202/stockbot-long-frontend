"use client";

import { useEffect, useMemo, useState } from "react";

import { LineChart, type ChartSeries } from "@/components/charts/LineChart";
import { Button } from "@/components/ui/Button";
import { ChartSkeleton, LoadError, MessageState, StaleNotice } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/Segmented";
import { Cell } from "@/components/ui/Sheet";
import { useMoney } from "@/hooks/useMoney";
import { useRangedHistory } from "@/hooks/useRangedHistory";
import type { ScaleKind } from "@/lib/chart/scale";
import { readCookie, writeCookie } from "@/lib/cookie";
import {
  DEFAULT_SELECTED,
  formatByUnit,
  formatTick,
  restoreSelection,
  selectedFamilies,
  type FamilyDef,
  type FamilyId,
  type FamilySelection,
} from "@/lib/performance-series";
import { TIME_RANGES, type TimeRange } from "@/lib/ranges";

import { HistoryTable } from "./HistoryTable";
import { SeriesPicker } from "./SeriesPicker";
import styles from "./Trends.module.css";

/** 勾選的指標記在 cookie，下次開啟沿用。 */
const COOKIE_KEY = "perf_overlay_series";

const AXES = [
  { value: "linear", label: "一般" },
  { value: "log", label: "對數" },
] as const satisfies readonly { value: ScaleKind; label: string }[];

/** 主要的圖高一點，輔助的圖矮一點，常用的三張可以同時放進一個螢幕。 */
const HEIGHTS: Record<FamilyId, number> = { assets: 320, drawdown: 190, exposure: 150, return: 240, annual: 220, pnl: 240, multiple: 260 };

/** 各圖共用的左右留白，上下的時間軸才會對齊。 */
const GUTTER = { left: 52, right: 148 };

/** 走勢圖：同一種單位的指標畫在同一張圖，各圖共用時間範圍與游標。 */
export function Trends() {
  const [range, setRange] = useState<TimeRange>("all");
  const [axis, setAxis] = useState<ScaleKind>("linear");
  const [selected, setSelected] = useState<string[]>(() => [...DEFAULT_SELECTED]);
  const [picking, setPicking] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const { points, error, isValidating, refresh } = useRangedHistory(range);

  // 掛載後才還原上次的勾選，伺服器輸出與第一次繪製都用預設值。
  useEffect(() => setSelected(restoreSelection(readCookie(COOKIE_KEY))), []);
  const choose = (keys: string[]) => {
    setSelected(keys);
    writeCookie(COOKIE_KEY, keys.join(","));
  };

  const dates = useMemo(() => (points ?? []).map((point) => point.date), [points]);
  const families = useMemo(() => selectedFamilies(selected), [selected]);

  return (
    <>
      <Cell className={styles.toolbar}>
        <div className={styles.controls}>
          <h2>走勢</h2>
          <Segmented
            label="時間範圍"
            options={TIME_RANGES}
            value={range}
            onChange={(next) => {
              setRange(next);
              setCursor(null);
            }}
          />
          {families.some(({ family }) => family.log) ? (
            <span className={styles.axis}>
              <span aria-hidden="true">座標</span>
              <Segmented label="座標" options={AXES} value={axis} onChange={setAxis} />
            </span>
          ) : null}
          <Button size="sm" aria-expanded={picking} aria-controls="series-picker" onClick={() => setPicking(!picking)}>
            選指標（{selected.length}）
          </Button>
        </div>
        {picking ? <SeriesPicker id="series-picker" selected={selected} onChange={choose} /> : null}
      </Cell>

      {!points || points.length < 2 || families.length === 0 ? (
        <Cell>
          {points && points.length >= 2 ? (
            <MessageState title="還沒有選指標" description="按「選指標」勾選想看的項目；同一種單位的會畫在同一張圖上。" />
          ) : points ? (
            <MessageState
              title={range === "all" ? "還沒有足夠的走勢資料" : "此區間資料不足"}
              description={range === "all" ? "系統累積兩個交易日以上的紀錄後，這裡就會畫出走勢。" : "這段期間的資料少於兩天，請選長一點的時間範圍。"}
            />
          ) : error ? (
            <LoadError title="無法載入歷史走勢" busy={isValidating} onRetry={refresh} />
          ) : (
            <ChartSkeleton height={HEIGHTS.assets} />
          )}
        </Cell>
      ) : (
        <>
          {error ? (
            <Cell>
              <StaleNotice>走勢更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice>
            </Cell>
          ) : null}
          {families.map((selection) => (
            <FamilyChart
              key={selection.family.id}
              selection={selection}
              points={points}
              dates={dates}
              axis={axis}
              cursor={cursor}
              onCursor={setCursor}
            />
          ))}
          <Cell className={styles.tableCell}>
            <HistoryTable points={points} families={families} />
          </Cell>
        </>
      )}
    </>
  );
}

interface FamilyChartProps {
  selection: FamilySelection;
  points: NonNullable<ReturnType<typeof useRangedHistory>["points"]>;
  dates: readonly string[];
  axis: ScaleKind;
  cursor: number | null;
  onCursor: (index: number | null) => void;
}

/** 一族指標一張圖。 */
function FamilyChart({ selection: { family, series }, points, dates, axis, cursor, onCursor }: FamilyChartProps) {
  const { scale } = useMoney();
  const lines = useMemo(
    () =>
      series.map((item): ChartSeries => {
        const factor = family.unit === "twd" ? scale : 1;
        return {
          key: item.key,
          label: item.label,
          color: item.color,
          dash: item.dash,
          // 跌幅與占比只有一條線時鋪底色，量感比較清楚；多條線疊色會混在一起。
          area: family.zero && series.length === 1,
          values: points.map((point) => {
            const value = item.accessor(point);
            return value === null ? null : value * factor;
          }),
        };
      }),
    [series, points, family, scale],
  );
  const { format, tick } = FORMATTERS[family.unit];
  const log = family.log && axis === "log";
  return (
    <Cell id={`trend-${family.id}`} title={family.title} meta={log ? `${family.note}，對數座標：漲跌幅相同、高度就相同` : family.note}>
      <LineChart
        label={family.title}
        dates={dates}
        series={lines}
        height={HEIGHTS[family.id]}
        kind={log ? "log" : "linear"}
        zero={family.zero}
        format={format}
        formatTick={tick}
        cursor={cursor}
        onCursor={onCursor}
        minGutter={GUTTER}
      />
    </Cell>
  );
}

/** 各單位的格式；放在模組層級，函式參照不變，圖表才不會每次重算。金額在畫圖前已乘上倍率。 */
const FORMATTERS: Record<FamilyDef["unit"], { format: (value: number) => string; tick: (value: number) => string }> = {
  twd: { format: (value) => formatByUnit(value, "twd"), tick: (value) => formatTick(value, "twd") },
  pct: { format: (value) => formatByUnit(value, "pct"), tick: (value) => formatTick(value, "pct") },
  mult: { format: (value) => formatByUnit(value, "mult"), tick: (value) => formatTick(value, "mult") },
};
