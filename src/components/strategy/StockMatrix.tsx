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

/** 以股票為欄的對照表（參數設定、目前狀態共用）；窄螢幕仍並排對照各檔。 */
export function StockMatrix({ columns, rows, caption, rowHeader }: StockMatrixProps) {
  return (
    // 列標題帶有說明時（參數表），窄螢幕要給第一欄多一點寬度
    <table className={styles.table} data-hints={rows.some((row) => row.hint) || undefined}>
      <caption className="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{rowHeader}</th>
          {columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">
              {row.label}
              {row.hint ? <small>{row.hint}</small> : null}
            </th>
            {columns.map((column, index) => {
              const cell = row.cells[index];
              return (
                <td key={column}>
                  {cell ? (
                    <>
                      <b className="num">{cell.value}</b>
                      {cell.note ? <small>{cell.note}</small> : null}
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
