import type { ReactNode } from "react";

import styles from "./strategy.module.css";

interface SectionProps {
  /** 區塊 id，供頁內跳轉與無障礙標題關聯。 */
  id: string;
  title: string;
  /** 標題旁的補充說明（日期、指標截止日等）。 */
  meta?: ReactNode;
  /** 標題列右側的操作（例如股票篩選）。 */
  actions?: ReactNode;
  children: ReactNode;
}

/** 策略監控頁的區塊外殼：標題列（標題 + 補充說明，右側可放操作）加內容。 */
export function Section({ id, title, meta, actions, children }: SectionProps) {
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-title`}>
      <div className={styles.sectionHead}>
        <div className={styles.sectionHeading}>
          <h2 id={`${id}-title`} className={styles.sectionTitle}>
            {title}
          </h2>
          {meta ? <span className={styles.sectionMeta}>{meta}</span> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
