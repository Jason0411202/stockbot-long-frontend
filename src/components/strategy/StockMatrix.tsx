import styles from "./StockMatrix.module.css";

/** 表格內單一儲存格：數值（強調）與補充說明（淡色）。 */
export interface MatrixCell {
  value: string;
  note?: string;
}

/** 表格的一列；cells 與 columns 依序對齊，沒有資料的欄位為 undefined。 */
export interface MatrixRow {
  key: string;
  label: string;
  /** 列標題下方的淡色說明。 */
  hint?: string;
  cells: (MatrixCell | undefined)[];
}

interface StockMatrixProps {
  /** 欄位標題（股票代號）。 */
  columns: readonly string[];
  rows: readonly MatrixRow[];
  /** 給讀屏使用的表格說明。 */
  caption: string;
  /** 第一欄的標題。 */
  rowHeader: string;
}

/** 以股票為欄的對照表（參數設定、目前狀態共用）；窄螢幕縮小字級與內距，仍並排對照各檔。 */
export function StockMatrix({ columns, rows, caption, rowHeader }: StockMatrixProps) {
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={styles.caption}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{rowHeader}</th>
            {columns.map((column) => (
              <th key={column} scope="col" className="num">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">
                <span className={styles.label}>{row.label}</span>
                {row.hint ? <span className={styles.hint}>{row.hint}</span> : null}
              </th>
              {columns.map((column, index) => {
                const cell = row.cells[index];
                return (
                  <td key={column}>
                    {cell ? (
                      <>
                        <span className={styles.value}>{cell.value}</span>
                        {cell.note ? <span className={styles.note}>{cell.note}</span> : null}
                      </>
                    ) : (
                      <span className={styles.empty}>—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
