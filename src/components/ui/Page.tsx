import type { ReactNode } from "react";

import styles from "./Page.module.css";

interface PageProps {
  title: ReactNode;
  /** 標題下的一兩句話：先說結論，再看細節。 */
  lead?: ReactNode;
  /** 標題列右側：資料時間或操作。 */
  aside?: ReactNode;
  children: ReactNode;
}

/** 一般頁面的外框：標題列加內容。 */
export function Page({ title, lead, aside, children }: PageProps) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {lead ? <p className={styles.lead}>{lead}</p> : null}
        </div>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </header>
      {children}
    </div>
  );
}

/** 頁尾聲明：每頁相同。 */
export function Disclaimer() {
  return (
    <footer className={styles.footer}>
      <p>模擬記帳，沒有真的下單。內容與回測結果只供工程與研究參考，不構成投資建議；歷史績效不代表未來績效。</p>
    </footer>
  );
}
