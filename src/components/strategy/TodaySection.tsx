"use client";

import { Button } from "@/components/ui/Button";
import { MessageState } from "@/components/ui/feedback";
import { Figure, FigureRow } from "@/components/ui/Figure";
import { useMoney } from "@/hooks/useMoney";
import { useStockNames } from "@/hooks/useStockNames";
import type { StrategyAccount, StrategyMonitorStock } from "@/lib/api/strategy-types";

import { StockDecisions } from "./StockDecisions";
import styles from "./TodaySection.module.css";

interface TodayContentProps {
  account: StrategyAccount;
  stocks: StrategyMonitorStock[];
  /** 按下「逐條檢視」：把虛擬碼篩選到該檔並跳到虛擬碼區。 */
  onInspect: (stockId: string) => void;
}

/** 「今天做了什麼」內容：開盤時的帳戶，加上每檔的決策與關鍵價位。 */
export function TodayContent({ account, stocks, onInspect }: TodayContentProps) {
  const names = useStockNames();
  return (
    <>
      <AccountStrip account={account} />
      {stocks.length === 0 ? (
        <div className={styles.empty}>
          <MessageState title="這天沒有股票資料" />
        </div>
      ) : (
        <StockDecisions
          stocks={stocks}
          names={names}
          footer={(stock) => (
            <Button variant="quiet" size="sm" className={styles.inspect} onClick={() => onInspect(stock.stock_id)}>
              逐條檢視這一檔
            </Button>
          )}
        />
      )}
    </>
  );
}

/** 帳戶總覽：開盤資產、現金（有買賣時列出決策前 → 後）與決策後持股市值。 */
function AccountStrip({ account }: { account: StrategyAccount }) {
  const money = useMoney();
  const before = money.amount(account.cash_before);
  const after = money.amount(account.cash_after);
  return (
    <div className={styles.account}>
      <FigureRow label="帳戶總覽">
        <Figure label="開盤資產" value={money.amount(account.equity)} />
        <Figure
          label="現金"
          value={
            before === after ? (
              after
            ) : (
              <>
                <span className={styles.before}>{before}</span>
                <span className={styles.arrow} role="img" aria-label="變成">
                  →
                </span>
                {after}
              </>
            )
          }
        />
        <Figure label="決策後的持股市值" value={money.amount(account.holding_value_after)} />
      </FigureRow>
    </div>
  );
}
