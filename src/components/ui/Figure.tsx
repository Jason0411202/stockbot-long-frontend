import type { ReactNode } from "react";

import styles from "./Figure.module.css";

interface FigureProps {
  label: ReactNode;
  value: ReactNode;
  /** 數字下方的補充：占比、比較基準。 */
  note?: ReactNode;
  size?: "md" | "lg";
}

/** 一個關鍵數字：小標籤、大數字、補充說明。需放在 dl 內。 */
export function Figure({ label, value, note, size = "md" }: FigureProps) {
  return (
    <div className={styles.figure} data-size={size}>
      <dt>{label}</dt>
      <dd>
        <span className={styles.value}>{value}</span>
        {note ? <span className={styles.note}>{note}</span> : null}
      </dd>
    </div>
  );
}

/** 一排關鍵數字；欄數隨寬度自動調整，以細線分隔。 */
export function FigureRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <dl className={styles.row} aria-label={label}>
      {children}
    </dl>
  );
}
