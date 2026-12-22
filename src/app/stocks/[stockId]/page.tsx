import type { Metadata } from "next";

import { StockDetail } from "@/components/stocks/StockDetail";

interface StockPageProps {
  params: Promise<{ stockId: string }>;
}

export async function generateMetadata({ params }: StockPageProps): Promise<Metadata> {
  const stockId = decodeURIComponent((await params).stockId);
  return { title: `${stockId} 走勢與買賣點`, description: `${stockId} 的歷史收盤價、每次買賣的位置與原因，以及接下來的關鍵價位。` };
}

export default async function StockPage({ params }: StockPageProps) {
  const stockId = decodeURIComponent((await params).stockId);
  return <StockDetail key={stockId} stockId={stockId} />;
}
