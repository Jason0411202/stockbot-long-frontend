import type { Metadata } from "next";

import { Performance } from "@/components/performance/Performance";

export const metadata: Metadata = {
  title: "策略績效",
  description: "策略和買進持有的長期對照：本金倍數、年化報酬、最大跌幅、逐年報酬，以及可以自選指標的走勢圖。",
};

export default function PerformancePage() {
  return <Performance />;
}
