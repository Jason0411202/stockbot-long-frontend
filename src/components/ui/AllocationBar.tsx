import { formatPercentPlain } from "@/lib/format";
import type { AllocationPart } from "@/lib/overview";

import styles from "./AllocationBar.module.css";

/** 資金配置條：各檔持股與現金占總資產的比例，寬度就是比例。 */
export function AllocationBar({ parts }: { parts: readonly AllocationPart[] }) {
  const text = (part: AllocationPart) => `${part.label} ${formatPercentPlain(part.ratio)}`;
  return (
    <div className={styles.wrap}>
      <div className={styles.bar} role="img" aria-label={`資金配置：${parts.map(text).join("、")}`}>
        {parts.map((part) => (
          <span key={part.key} className={styles.part} data-kind={part.kind} style={{ flexGrow: part.ratio }} title={text(part)} />
        ))}
      </div>
      <ul className={styles.legend} aria-hidden="true">
        {parts.map((part) => (
          <li key={part.key} data-kind={part.kind}>
            {part.label} <b>{formatPercentPlain(part.ratio)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
