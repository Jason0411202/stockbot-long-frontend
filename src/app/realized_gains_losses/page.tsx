import type { Metadata } from "next";

import { Realized } from "@/components/realized/Realized";

export const metadata: Metadata = {
  title: "已實現損益",
  description: "每次賣出賺了還是賠了、為什麼賣，以及當時賣掉的買進批次。",
};

export default function RealizedPage() {
  return <Realized />;
}
