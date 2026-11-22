import { MessageState } from "@/components/ui/feedback";
import type { StrategyMonitorStock } from "@/lib/api/strategy-types";
import { alignState } from "@/lib/strategy-path";

import { StockMatrix, type MatrixRow } from "./StockMatrix";

/** 目前狀態：決策後各檔的持股、停利線、冷卻等狀態，同一個項目跨股票對齊成一列。 */
export function StateSection({ stocks }: { stocks: StrategyMonitorStock[] }) {
  const rows: MatrixRow[] = alignState(stocks).map((row) => ({
    key: row.id,
    label: row.label,
    cells: row.cells.map((cell) => (cell ? { value: cell.value, note: cell.note } : undefined)),
  }));

  if (rows.length === 0) return <MessageState title="這天沒有狀態資料" />;

  return (
    <StockMatrix
      columns={stocks.map((stock) => stock.stock_id)}
      rows={rows}
      caption="決策後各檔的目前狀態"
      rowHeader="項目"
    />
  );
}
