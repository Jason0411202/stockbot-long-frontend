/** 首頁用的資料整理：圖表序列與資金配置。純函式，不依賴 React。 */

import type { PerformanceHistoryPoint } from "./api/types";
import type { Holding } from "./holdings";

/** 資產走勢圖要用的三條序列，和 dates 等長；金額已乘上顯示倍率。 */
export interface EquitySeries {
  dates: string[];
  strategy: (number | null)[];
  benchmark: (number | null)[];
  invested: (number | null)[];
}

/**
 * 取出資產走勢。策略優先用模擬帳本的實際紀錄；帳本若沒有涵蓋整段期間就整條改用回測，
 * 不把兩種來源接在同一條線上。
 */
export function equitySeries(points: readonly PerformanceHistoryPoint[], scale: number): EquitySeries {
  const ledgerIsComplete = points.every((point) => point.total_equity !== null);
  const scaled = (value: number | null) => (value === null ? null : value * scale);
  return {
    dates: points.map((point) => point.date),
    strategy: points.map((point) => scaled(ledgerIsComplete ? point.total_equity : point.strat_equity)),
    benchmark: points.map((point) => scaled(point.bh_equity)),
    invested: points.map((point) => scaled(point.invested)),
  };
}

/** 資金配置的一段；ratio 為占總資產的百分比。 */
export interface AllocationPart {
  key: string;
  label: string;
  ratio: number;
  kind: "holding" | "cash";
}

/** 總資產分成各檔持股與現金；沒有行情的持股不列（無法估值），現金補足剩下的比例。 */
export function allocation(holdings: readonly Holding[], totalEquity: number, cash: number): AllocationPart[] {
  if (!(totalEquity > 0)) return [];
  const parts: AllocationPart[] = holdings.flatMap((holding) =>
    holding.value === null || holding.value <= 0
      ? []
      : [{ key: holding.stockId, label: holding.stockId, ratio: (holding.value / totalEquity) * 100, kind: "holding" as const }],
  );
  if (cash > 0) parts.push({ key: "cash", label: "現金", ratio: (cash / totalEquity) * 100, kind: "cash" });
  return parts;
}
