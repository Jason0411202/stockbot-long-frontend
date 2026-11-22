import type { StrategyGlossaryEntry } from "@/lib/api/strategy-types";

import styles from "./Glossary.module.css";

/** 名詞解釋：預設收合，展開後依序列出名詞與白話說明。 */
export function Glossary({ entries }: { entries: StrategyGlossaryEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <details id="glossary" className={styles.glossary}>
      <summary className={styles.summary}>
        <h2 className={styles.title}>名詞解釋</h2>
        <span className={styles.count}>{entries.length} 項</span>
        <span className={styles.chevron} aria-hidden="true" />
      </summary>
      <dl className={styles.list}>
        {entries.map((entry) => (
          <div key={entry.term}>
            <dt>{entry.term}</dt>
            <dd>{entry.meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
