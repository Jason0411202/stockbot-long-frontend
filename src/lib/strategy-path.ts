/**
 * 策略監控的虛擬碼路徑處理：把「每檔股票走過哪幾條規則」對應到虛擬碼每一行的標記與依據，
 * 並決定哪些行當天沒有任何股票走到（淡化顯示）。純函式，不依賴 React。
 */

import type {
  StepStatus,
  StrategyLine,
  StrategyMonitorStock,
  StrategyOrder,
  StrategyStateItem,
  StrategyStep,
} from "@/lib/api/strategy-types";

/** 股票篩選器代表「全部股票」的值。 */
export const ALL_STOCKS = "all";

/** 虛擬碼標記：成立 / 不成立 / 略過（沒走到的行視同略過）。 */
export type Mark = StepStatus;

/** 標記對應的符號。 */
export const MARK_GLYPH: Record<Mark, string> = { yes: "✓", no: "✗", skip: "—" };

/** 標記對應的讀屏文字。 */
export const MARK_LABEL: Record<Mark, string> = { yes: "成立", no: "不成立", skip: "略過" };

/** 某檔股票在某一條虛擬碼規則上的結果；fired 表示當天的委託就是由這條規則觸發。 */
export interface PseudocodeMark {
  stockId: string;
  mark: Mark;
  fired: "buy" | "sell" | null;
  /** 判斷的依據（後端寫好的說明，例如「開盤 73.55 高於停利線 67.53」）；沒有時為空字串。 */
  detail: string;
}

/** 某檔股票因為某條規則而成交的委託。 */
export interface PseudocodeOrder {
  stockId: string;
  order: StrategyOrder;
}

/** 虛擬碼的一行，附上各檔的結果與是否有股票走到。 */
export interface PseudocodeRow {
  line: StrategyLine;
  /** 沒有 id 的行是動作文字（例如「整檔賣出。」）。 */
  action: boolean;
  reached: boolean;
  /** 可見股票的委託是由這條規則（動作行則為其上一層規則）觸發時的買賣方向。 */
  fired: "buy" | "sell" | null;
  /** 各檔的結果；標題行、動作行與沒有股票資料時為空。 */
  marks: PseudocodeMark[];
  /** 動作行才有：上一層規則成立而實際成交的委託。 */
  orders: PseudocodeOrder[];
}

/** 取出某檔股票在某條規則上的路徑項目；沒走到時回傳 undefined。 */
export function findStep(stock: StrategyMonitorStock, lineId: string): StrategyStep | undefined {
  return stock.path.find((step) => step.line === lineId);
}

/** 路徑項目轉成標記；沒有項目或狀態未知時一律視為略過。 */
export function markOf(step: StrategyStep | undefined): Mark {
  return step?.status === "yes" || step?.status === "no" ? step.status : "skip";
}

/** 找出某一行的父層：往前最近、縮排更淺的一行；沒有時回傳 -1。 */
function parentIndex(lines: readonly StrategyLine[], index: number): number {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (lines[i].depth < lines[index].depth) return i;
  }
  return -1;
}

/**
 * 依篩選器挑出可見股票，替虛擬碼每一行算出各檔的標記、依據、成交委託與「是否有股票走到」。
 * - 有 id 的規則行：至少一檔可見股票評估過（成立或不成立）才算走到；標題行則看其底下是否有規則被走到。
 * - 沒有 id 的動作行：其上一層規則至少一檔可見股票成立才算走到。
 * - 沒有任何可見股票（尚無快照）時所有行都視為走到，不淡化也沒有標記。
 */
export function buildPseudocodeRows(
  lines: readonly StrategyLine[],
  stocks: readonly StrategyMonitorStock[],
  filter: string = ALL_STOCKS,
): PseudocodeRow[] {
  const visible = filter === ALL_STOCKS ? stocks : stocks.filter((stock) => stock.stock_id === filter);

  // 每條規則行是否被可見股票評估過（成立或不成立）。
  const evaluated = lines.map(
    (line) => line.id !== "" && visible.some((stock) => markOf(findStep(stock, line.id)) !== "skip"),
  );

  // 動作行看上一層規則是否成立；規則行看自己或底下的規則是否被評估過。
  const reachedAt = (index: number): boolean => {
    const line = lines[index];
    if (line.id === "") {
      const parent = parentIndex(lines, index);
      if (parent < 0 || lines[parent].id === "") return true;
      return visible.some((stock) => markOf(findStep(stock, lines[parent].id)) === "yes");
    }
    if (evaluated[index]) return true;
    for (let i = index + 1; i < lines.length && lines[i].depth > line.depth; i += 1) {
      if (evaluated[i]) return true;
    }
    return false;
  };

  // 某檔股票的委託是否由這條規則觸發，是的話回傳買賣方向。
  const firedBy = (stock: StrategyMonitorStock, ruleId: string): "buy" | "sell" | null =>
    stock.order && stock.order.rule === ruleId ? stock.order.side : null;

  return lines.map((line, index) => {
    const action = line.id === "";
    const hasEntry = !action && visible.some((stock) => findStep(stock, line.id) !== undefined);
    const showMarks = !action && (line.depth > 0 || hasEntry);
    // 動作行沿用上一層規則的 id 來判斷是否為觸發委託的那一行。
    const ruleId = action ? (lines[parentIndex(lines, index)]?.id ?? "") : line.id;
    return {
      line,
      action,
      reached: visible.length === 0 ? true : reachedAt(index),
      fired: ruleId === "" ? null : (visible.map((stock) => firedBy(stock, ruleId)).find(Boolean) ?? null),
      marks: showMarks
        ? visible.map((stock) => {
            const step = findStep(stock, line.id);
            return {
              stockId: stock.stock_id,
              mark: markOf(step),
              fired: firedBy(stock, line.id),
              detail: step?.detail ?? "",
            };
          })
        : [],
      orders:
        action && ruleId !== ""
          ? visible.flatMap((stock) =>
              stock.order && firedBy(stock, ruleId) ? [{ stockId: stock.stock_id, order: stock.order }] : [],
            )
          : [],
    };
  });
}

/** 目前狀態表的一列：同一個 id 在各檔股票的狀態值（沒有該項的股票為 undefined）。 */
export interface StateRow {
  id: string;
  label: string;
  cells: (StrategyStateItem | undefined)[];
}

/** 依 state[].id 把各檔股票的狀態對齊成列，列順序依第一次出現的順序。 */
export function alignState(stocks: readonly StrategyMonitorStock[]): StateRow[] {
  const rows = new Map<string, StateRow>();
  stocks.forEach((stock, column) => {
    for (const item of stock.state) {
      let row = rows.get(item.id);
      if (!row) {
        row = { id: item.id, label: item.label, cells: stocks.map(() => undefined) };
        rows.set(item.id, row);
      }
      row.cells[column] = item;
    }
  });
  return [...rows.values()];
}

/** 去掉 headline 開頭與市況標籤重複的「多頭 · ／空頭 · 」前綴（市況另以標籤顯示）。 */
export function stripRegimePrefix(headline: string): string {
  return headline.replace(/^(?:多頭|空頭)\s*[·・]\s*(?=\S)/, "");
}

/** 一句話結論的「決策標籤」長度上限（字）；超過代表冒號前不是標籤而是一般句子。 */
const HEADLINE_LEAD_MAX = 16;

/** 把一句話結論拆成第一個全形冒號前的決策標籤（例如「不動作」「空頭停利出場」）與其餘說明。 */
export function splitHeadline(headline: string): { lead: string; rest: string } {
  const index = headline.indexOf("：");
  if (index <= 0 || index > HEADLINE_LEAD_MAX) return { lead: "", rest: headline };
  return { lead: headline.slice(0, index), rest: headline.slice(index) };
}
