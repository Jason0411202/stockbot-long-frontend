import type { ReactNode } from "react";

import { Button } from "./Button";
import styles from "./feedback.module.css";

interface MessageStateProps {
  title: string;
  description?: ReactNode;
  tone?: "muted" | "error";
  action?: ReactNode;
}

/** 空狀態與錯誤狀態：說明發生什麼事，以及可以怎麼做。 */
export function MessageState({ title, description, tone = "muted", action }: MessageStateProps) {
  return (
    <div className={styles.message} data-tone={tone}>
      <p className={styles.messageTitle}>{title}</p>
      {description ? <p className={styles.messageDesc}>{description}</p> : null}
      {action ? <div className={styles.messageAction}>{action}</div> : null}
    </div>
  );
}

interface LoadErrorProps {
  title: string;
  description?: ReactNode;
  /** 正在重試時停用按鈕。 */
  busy: boolean;
  onRetry: () => void;
}

/** 讀取失敗：說明系統會自動重試，也提供立即重試。 */
export function LoadError({
  title,
  description = "後端暫時連不上，系統會自動再試；也可以現在重試。",
  busy,
  onRetry,
}: LoadErrorProps) {
  return (
    <MessageState
      tone="error"
      title={title}
      description={description}
      action={
        <Button onClick={onRetry} disabled={busy}>
          重新載入
        </Button>
      }
    />
  );
}

/** 載入中的佔位：灰色文字行，寬度參差，不搶注意力。 */
export function Skeleton({ lines = 4, label = "載入中" }: { lines?: number; label?: string }) {
  return (
    <div className={styles.skeleton} role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} className={styles.skeletonLine} />
      ))}
    </div>
  );
}

/** 圖表載入中的佔位：維持和圖表一樣的高度，避免內容跳動。 */
export function ChartSkeleton({ height }: { height: number }) {
  return <div className={styles.chartSkeleton} style={{ height }} role="status" aria-label="載入圖表" />;
}

/** 已經有資料、但背景更新失敗：保留舊資料並提示。 */
export function StaleNotice({ children }: { children: ReactNode }) {
  return (
    <p className={styles.stale} role="alert">
      {children}
    </p>
  );
}
