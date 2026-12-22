"use client";

import { useMemo } from "react";

import { LoadError, MessageState, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Page } from "@/components/ui/Page";
import { Cell, Sheet } from "@/components/ui/Sheet";
import { useLatestDecisions } from "@/hooks/useLatestDecisions";
import { useUnrealized } from "@/hooks/usePortfolio";
import { useStockStatistics } from "@/hooks/useStocks";
import { useToday } from "@/hooks/useToday";
import { groupHoldings } from "@/lib/holdings";
import { drawdownSentence } from "@/lib/narrative";

import { WatchRow } from "./WatchRow";

/** 追蹤標的頁：每檔一列，由左到右是現在的價格、近一年的走勢與位置、上次更便宜或更貴的時間與持有狀況。 */
export function Watchlist() {
  const today = useToday();
  const { rows, error, isValidating, refresh } = useStockStatistics();
  const { rows: lots } = useUnrealized();
  const decisions = useLatestDecisions();
  const holdings = useMemo(
    () => new Map(groupHoldings(lots ?? []).map((holding) => [holding.stockId, holding])),
    [lots],
  );

  if (!rows || rows.length === 0) {
    return (
      <Page title="追蹤標的">
        <Sheet>
          <Cell>
            {rows ? (
              <MessageState title="目前沒有追蹤標的" description="在後端設定要追蹤的股票之後，這裡會列出每一檔的價格與走勢。" />
            ) : error ? (
              <LoadError title="無法載入追蹤標的" busy={isValidating} onRetry={refresh} />
            ) : (
              <Skeleton lines={8} label="載入追蹤標的" />
            )}
          </Cell>
        </Sheet>
      </Page>
    );
  }

  // 近一年最高用策略自己算的價位，和「關鍵價位」顯示的是同一個數字。
  const peaks = rows.flatMap(({ stock_id: stockId, today_price: price }) => {
    const high = decisions.get(stockId)?.levels?.find((level) => level.id === "high")?.price;
    return high && price > 0 ? [{ stockId, price, high }] : [];
  });
  return (
    <Page title="追蹤標的" lead={drawdownSentence(peaks) || "策略追蹤的股票，以及現在的價格在近一年裡的位置。"}>
      {error ? <StaleNotice>更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice> : null}
      <Sheet>
        {rows.map((row) => (
          <WatchRow
            key={row.stock_id}
            stock={row}
            decision={decisions.get(row.stock_id)}
            holding={holdings.get(row.stock_id)}
            holdingKnown={lots !== undefined}
            today={today}
          />
        ))}
      </Sheet>
    </Page>
  );
}
