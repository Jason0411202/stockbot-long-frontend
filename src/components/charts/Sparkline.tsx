"use client";

import { useMemo } from "react";

import { useElementWidth } from "@/hooks/useElementWidth";
import { linePath } from "@/lib/chart/path";
import { linearScale, valueDomain } from "@/lib/chart/scale";

import styles from "./Sparkline.module.css";

interface SparklineProps {
  values: readonly number[];
  height: number;
  /** 讀屏用的內容摘要。 */
  label: string;
}

/** 小型走勢線：只看形狀，不標座標；最後一點以圓點標出目前位置。 */
export function Sparkline({ values, height, label }: SparklineProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const shape = useMemo(() => {
    const domain = valueDomain(values, { kind: "linear" });
    if (width === 0 || domain === null) return null;
    const x = linearScale([0, Math.max(values.length - 1, 1)], [2, width - 6]);
    const y = linearScale(domain, [height - 4, 4]);
    const xs = values.map((_, index) => x(index));
    return { path: linePath(xs, values.map(y)), endX: xs[xs.length - 1], endY: y(values[values.length - 1]) };
  }, [values, width, height]);

  return (
    <div ref={ref} className={styles.spark} style={{ height }} role="img" aria-label={label}>
      {shape ? (
        <svg width={width} height={height} aria-hidden="true">
          <path className={styles.line} d={shape.path} />
          <circle className={styles.dot} cx={shape.endX} cy={shape.endY} r={4} />
        </svg>
      ) : null}
    </div>
  );
}
