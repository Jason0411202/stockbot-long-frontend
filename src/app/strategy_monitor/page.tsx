import { StrategyMonitor } from "@/components/strategy/StrategyMonitor";
import { PageShell } from "@/components/ui";

export const metadata = {
  title: "策略監控",
  description: "用虛擬碼逐條檢視牛熊階梯策略每個交易日的決策：每檔的參數、目前狀態，以及買賣的原因。",
};

export default function StrategyMonitorPage() {
  return (
    <PageShell
      eyebrow="Strategy monitor"
      title="策略監控"
      description="每個交易日開盤，系統依下面的規則自動決定買賣。"
    >
      <StrategyMonitor />
    </PageShell>
  );
}
