import type { Metadata } from "next";

import { Watchlist } from "@/components/stocks/Watchlist";

export const metadata: Metadata = {
  title: "追蹤標的",
  description: "策略追蹤的股票：現在的價格、近一年的走勢與位置，以及目前有沒有持股。",
};

export default function WatchlistPage() {
  return <Watchlist />;
}
