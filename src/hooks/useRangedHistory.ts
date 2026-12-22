"use client";

import { useMemo } from "react";

import { shiftMonths } from "@/lib/dates";
import { needsDailyDetail, sliceRange, type TimeRange } from "@/lib/ranges";

import { usePerformanceHistory } from "./usePerformance";

/**
 * 依時間範圍取得績效序列。全期序列一定會載入；選一年以內的範圍時，
 * 另外向後端要近一年的逐日資料（各個短範圍共用同一份），載入前先用全期序列裁切出來的點頂著。
 */
export function useRangedHistory(range: TimeRange) {
  const full = usePerformanceHistory();
  const lastDate = full.points?.at(-1)?.date ?? "";
  const daily = needsDailyDetail(range);
  const detail = usePerformanceHistory(daily && lastDate ? shiftMonths(lastDate, -12) : "");

  const points = useMemo(() => {
    const source = daily && detail.points && detail.points.length > 1 ? detail.points : full.points;
    return source ? sliceRange(source, range) : undefined;
  }, [daily, detail.points, full.points, range]);

  return { ...full, points };
}
