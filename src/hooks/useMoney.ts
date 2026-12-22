"use client";

import { useMemo } from "react";

import { useAmountScale } from "@/contexts/AmountScaleContext";
import { formatAmount, formatCompactAmount, formatCurrency, formatSignedAmount } from "@/lib/format";

/** 已套用全站金額倍率的格式化函式；股價、股數與百分比不經過這裡。 */
export function useMoney() {
  const { scale } = useAmountScale();
  return useMemo(
    () => ({
      scale,
      /** 1,071,867（表格與大數字） */
      amount: (value: unknown) => formatAmount(value, scale),
      /** +971,867 */
      signed: (value: unknown) => formatSignedAmount(value, scale),
      /** $18,138（句子裡） */
      currency: (value: unknown) => formatCurrency(value, scale),
      /** 107.2 萬 */
      compact: (value: unknown) => formatCompactAmount(value, scale),
    }),
    [scale],
  );
}
