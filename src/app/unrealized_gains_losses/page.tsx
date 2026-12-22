import type { Metadata } from "next";

import { Holdings } from "@/components/holdings/Holdings";

export const metadata: Metadata = {
  title: "未實現損益",
  description: "目前持有的股票、每一筆買進的帳面損益，以及離停利線還有多遠。",
};

export default function UnrealizedPage() {
  return <Holdings />;
}
