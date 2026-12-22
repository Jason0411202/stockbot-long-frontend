"use client";

import type { ReactNode } from "react";
import { SWRConfig } from "swr";

import { AmountScaleProvider } from "@/contexts/AmountScaleContext";
import { SWR_CONFIG } from "@/hooks/swr-options";

/** 全站共用的狀態：資料請求設定與金額倍率。 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={SWR_CONFIG}>
      <AmountScaleProvider>{children}</AmountScaleProvider>
    </SWRConfig>
  );
}
