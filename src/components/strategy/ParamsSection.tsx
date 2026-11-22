import type { StrategyDefinition } from "@/lib/api/strategy-types";

import styles from "./ParamsSection.module.css";
import { StockMatrix, type MatrixRow } from "./StockMatrix";

/** 參數設定：每檔一欄的參數表，下方列出兩檔共用的設定。 */
export function ParamsSection({ definition }: { definition: StrategyDefinition }) {
  const rows: MatrixRow[] = definition.params.map((param) => ({
    key: param.id,
    label: param.label,
    hint: param.note,
    cells: param.values.map((value) => ({ value })),
  }));

  return (
    <div className={styles.params}>
      <StockMatrix columns={definition.stocks} rows={rows} caption="各檔參數" rowHeader="參數" />
      {definition.shared.length > 0 ? (
        <div className={styles.shared}>
          <h3 className={styles.sharedTitle}>兩檔相同</h3>
          <dl className={styles.sharedList}>
            {definition.shared.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </div>
  );
}
