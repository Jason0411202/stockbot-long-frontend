import type { ReactNode } from "react";

import { trendOf } from "@/lib/format";

import styles from "./Trend.module.css";

/** 依正負上色的數字：正紅、負綠（台股慣例），零與沒有資料維持墨色。 */
export function Trend({ of, children }: { of: unknown; children: ReactNode }) {
  return (
    <span className={styles.trend} data-trend={trendOf(of)}>
      {children}
    </span>
  );
}
