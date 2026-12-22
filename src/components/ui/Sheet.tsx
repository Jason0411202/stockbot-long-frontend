import type { HTMLAttributes, ReactNode } from "react";

import styles from "./Sheet.module.css";

/** 一張帳頁：內容分成幾格，格與格之間只用細線隔開。 */
export function Sheet({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={className ? `${styles.sheet} ${className}` : styles.sheet} {...props} />;
}

interface CellProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** 桌機版占 12 欄中的幾欄；手機一律整列。 */
  span?: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;
  title?: ReactNode;
  /** 標題旁的補充說明。 */
  meta?: ReactNode;
  /** 標題列右側的操作或連結。 */
  actions?: ReactNode;
  /** 內容自己處理留白（表格貼齊左右邊）。 */
  flush?: boolean;
  children: ReactNode;
}

/** 帳頁裡的一格；有標題時以 section 呈現並和標題關聯。 */
export function Cell({ span = 12, title, meta, actions, flush, id, className, children, ...props }: CellProps) {
  const Tag = title ? "section" : "div";
  const titleId = id && title ? `${id}-title` : undefined;
  return (
    <Tag
      id={id}
      className={className ? `${styles.cell} ${className}` : styles.cell}
      data-span={span}
      data-flush={flush || undefined}
      aria-labelledby={titleId}
      {...props}
    >
      {title ? (
        <div className={styles.head}>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {meta ? <span className={styles.meta}>{meta}</span> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
