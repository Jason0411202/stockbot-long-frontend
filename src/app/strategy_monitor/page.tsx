import type { Metadata } from "next";

import { StrategyMonitor } from "@/components/strategy/StrategyMonitor";

export const metadata: Metadata = {
  title: "策略監控",
  description: "逐條檢視牛熊階梯策略每個交易日的決策：每檔走過哪些規則、為什麼買賣，以及接下來的關鍵價位。",
};

export default function StrategyMonitorPage() {
  return <StrategyMonitor />;
}
