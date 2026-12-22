/**
 * 績效走勢的指標目錄（單一真實來源）。
 *
 * 22 個指標依「量的是什麼」分成七族，同一族畫在同一張圖、共用一條數值軸；
 * 不同單位絕不疊在同一張圖上。每一族各自的顏色固定跟著指標走，勾選其他指標不會改變既有顏色。
 * 欄位契約見 docs/backend-request-performance-history.md。
 */

import type { PerformanceHistoryPoint } from "./api/types";
import { formatAmount, formatCompactAmount, formatMultiple, formatNumber, formatPercentPlain } from "./format";

/** 數值單位。 */
export type SeriesUnit = "twd" | "pct" | "mult";

/** 指標族：一族一張圖。 */
export type FamilyId = "assets" | "drawdown" | "exposure" | "return" | "annual" | "pnl" | "multiple";

export interface FamilyDef {
  id: FamilyId;
  title: string;
  /** 標題旁的白話說明。 */
  note: string;
  unit: SeriesUnit;
  /** 數值軸是否一定包含 0（回撤、損益、占比從 0 讀起才看得出大小）。 */
  zero: boolean;
  /** 是否適合對數軸（只有恆為正、跨好幾倍的量）。 */
  log: boolean;
}

export const FAMILIES: readonly FamilyDef[] = [
  { id: "assets", title: "資產", note: "元", unit: "twd", zero: false, log: true },
  { id: "drawdown", title: "從高點跌多少", note: "距離當時歷史高點的跌幅", unit: "pct", zero: true, log: false },
  { id: "exposure", title: "資金用在哪裡", note: "占總資產的比例", unit: "pct", zero: true, log: false },
  { id: "return", title: "累積報酬率", note: "相對投入本金", unit: "pct", zero: true, log: false },
  { id: "annual", title: "年化報酬率", note: "從起點算到當天；前幾個月波動很大", unit: "pct", zero: true, log: false },
  { id: "pnl", title: "損益", note: "元", unit: "twd", zero: true, log: false },
  { id: "multiple", title: "本金倍數", note: "資產是投入本金的幾倍", unit: "mult", zero: false, log: true },
];

export interface SeriesDef {
  /** 唯一鍵；對應後端欄位名，也是 cookie 裡的值。 */
  key: string;
  family: FamilyId;
  label: string;
  /** 線條顏色（CSS 變數，跟著主題切換）。 */
  color: string;
  /** 輔助線（投入本金）畫成虛線。 */
  dash?: boolean;
  accessor: (point: PerformanceHistoryPoint) => number | null;
}

const COLOR = {
  strategy: "var(--chart-strategy)",
  benchmark: "var(--chart-benchmark)",
  ledger: "var(--chart-ledger)",
  holding: "var(--chart-holding)",
  cash: "var(--chart-cash)",
  capital: "var(--chart-capital)",
} as const;

export const SERIES: readonly SeriesDef[] = [
  { key: "strat_equity", family: "assets", label: "策略", color: COLOR.strategy, accessor: (p) => p.strat_equity },
  { key: "bh_equity", family: "assets", label: "買進持有", color: COLOR.benchmark, accessor: (p) => p.bh_equity },
  { key: "invested", family: "assets", label: "投入本金", color: COLOR.capital, dash: true, accessor: (p) => p.invested },
  { key: "total_equity", family: "assets", label: "模擬帳本", color: COLOR.ledger, accessor: (p) => p.total_equity },
  { key: "holding_value", family: "assets", label: "持股市值", color: COLOR.holding, accessor: (p) => p.holding_value },
  { key: "cash", family: "assets", label: "現金", color: COLOR.cash, accessor: (p) => p.cash },

  { key: "strat_drawdown", family: "drawdown", label: "策略", color: COLOR.strategy, accessor: (p) => p.strat_drawdown },
  { key: "bh_drawdown", family: "drawdown", label: "買進持有", color: COLOR.benchmark, accessor: (p) => p.bh_drawdown },
  { key: "max_drawdown", family: "drawdown", label: "帳本最大跌幅", color: COLOR.ledger, accessor: (p) => p.max_drawdown },

  { key: "holding_ratio", family: "exposure", label: "持股", color: COLOR.holding, accessor: (p) => p.holding_ratio },
  { key: "cash_ratio", family: "exposure", label: "現金", color: COLOR.cash, accessor: (p) => p.cash_ratio },

  { key: "strat_return_rate", family: "return", label: "策略", color: COLOR.strategy, accessor: (p) => p.strat_return_rate },
  { key: "bh_return_rate", family: "return", label: "買進持有", color: COLOR.benchmark, accessor: (p) => p.bh_return_rate },
  { key: "total_return_rate", family: "return", label: "模擬帳本", color: COLOR.ledger, accessor: (p) => p.total_return_rate },

  { key: "strat_cagr", family: "annual", label: "策略", color: COLOR.strategy, accessor: (p) => p.strat_cagr },
  { key: "cagr", family: "annual", label: "模擬帳本", color: COLOR.ledger, accessor: (p) => p.cagr },

  { key: "total_pnl", family: "pnl", label: "總損益", color: COLOR.ledger, accessor: (p) => p.total_pnl },
  { key: "realized_pnl", family: "pnl", label: "已實現", color: COLOR.cash, accessor: (p) => p.realized_pnl },
  { key: "unrealized_pnl", family: "pnl", label: "未實現", color: COLOR.holding, accessor: (p) => p.unrealized_pnl },

  { key: "strat_multiple", family: "multiple", label: "策略", color: COLOR.strategy, accessor: (p) => p.strat_multiple },
  { key: "bh_multiple", family: "multiple", label: "買進持有", color: COLOR.benchmark, accessor: (p) => p.bh_multiple },
  { key: "multiple", family: "multiple", label: "模擬帳本", color: COLOR.ledger, accessor: (p) => p.multiple },
];

/** key → SeriesDef 查表。 */
export const SERIES_BY_KEY: Readonly<Record<string, SeriesDef>> = Object.fromEntries(
  SERIES.map((series) => [series.key, series]),
);

/** 沒有選過指標時顯示的內容：資產、跌幅各自對照買進持有，加上持股比例。 */
export const DEFAULT_SELECTED: readonly string[] = [
  "strat_equity",
  "bh_equity",
  "invested",
  "strat_drawdown",
  "bh_drawdown",
  "holding_ratio",
];

/** 舊版頁面一開啟就會寫進 cookie 的預設組合；它不是使用者選的，視同沒有選過。 */
const LEGACY_DEFAULT = ["total_equity", "strat_equity", "bh_equity", "invested"];

/** 過濾掉未知的 key、保序去重。 */
export function sanitizeSelection(keys: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const key of keys) {
    if (SERIES_BY_KEY[key] && !seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

/** 由 cookie 還原勾選；沒有 cookie 或只是舊版預設值時用新的預設，使用者全部取消則保持空白。 */
export function restoreSelection(cookie: string | null): string[] {
  if (cookie === null) return [...DEFAULT_SELECTED];
  const keys = sanitizeSelection(cookie.split(","));
  const isLegacy = keys.length === LEGACY_DEFAULT.length && LEGACY_DEFAULT.every((key) => keys.includes(key));
  return isLegacy ? [...DEFAULT_SELECTED] : keys;
}

/** 一張圖要畫的內容：指標族與其中被勾選的指標。 */
export interface FamilySelection {
  family: FamilyDef;
  series: SeriesDef[];
}

/** 把勾選的指標分到各族；順序固定依目錄，不受勾選先後影響。 */
export function selectedFamilies(selected: readonly string[]): FamilySelection[] {
  const chosen = new Set(selected);
  return FAMILIES.map((family) => ({
    family,
    series: SERIES.filter((series) => series.family === family.id && chosen.has(series.key)),
  })).filter(({ series }) => series.length > 0);
}

/** 完整數值（提示框與表格用）；沒有資料時為破折號。金額會套用顯示倍率。 */
export function formatByUnit(value: number | null | undefined, unit: SeriesUnit, scale = 1): string {
  if (value === null || value === undefined) return "—";
  if (unit === "twd") return formatAmount(value, scale);
  if (unit === "mult") return formatMultiple(value);
  return formatPercentPlain(value, 2);
}

/** 座標軸刻度用的精簡數值；金額在畫圖前已乘上倍率，這裡不再縮放。 */
export function formatTick(value: number, unit: SeriesUnit): string {
  if (unit === "twd") return formatCompactAmount(value);
  const digits = Number.isInteger(value) ? 0 : 1;
  return unit === "mult" ? `${formatNumber(value, digits)} 倍` : `${formatNumber(value, digits)}%`;
}

/** 每個月最後一筆資料，由新到舊；用來把走勢整理成好讀的表格。 */
export function monthEnds(points: readonly PerformanceHistoryPoint[]): PerformanceHistoryPoint[] {
  const months = new Map<string, PerformanceHistoryPoint>();
  for (const point of points) months.set(point.date.slice(0, 7), point);
  return [...months.values()].reverse();
}
