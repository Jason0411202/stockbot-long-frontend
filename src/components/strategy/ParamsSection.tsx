import type { StrategyDefinition, StrategyShared } from "@/lib/api/strategy-types";

import styles from "./ParamsSection.module.css";
import { StockMatrix, type MatrixRow } from "./StockMatrix";

/** 參數設定：每檔一欄的參數表。 */
export function ParamsSection({ definition }: { definition: StrategyDefinition }) {
  const rows: MatrixRow[] = definition.params.map((param) => ({
    key: param.id,
    label: param.label,
    hint: param.note,
    cells: param.values.map((value) => ({ value })),
  }));
  return <StockMatrix columns={definition.stocks} rows={rows} caption="各檔參數" rowHeader="參數" />;
}

/** 各檔共用的設定，不分股票。 */
export function SharedSettings({ items }: { items: readonly StrategyShared[] }) {
  return (
    <dl className={styles.shared}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
