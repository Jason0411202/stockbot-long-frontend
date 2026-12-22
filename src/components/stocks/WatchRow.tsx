"use client";

import Link from "next/link";
import { useMemo } from "react";

import { Sparkline } from "@/components/charts/Sparkline";
import { ChartSkeleton } from "@/components/ui/feedback";
import { RegimeTag } from "@/components/ui/Seal";
import { Cell } from "@/components/ui/Sheet";
import { Trend } from "@/components/ui/Trend";
import { useStockHistory } from "@/hooks/useStocks";
import type { StrategyMonitorStock } from "@/lib/api/strategy-types";
import type { StockStatistic } from "@/lib/api/types";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";
import type { Holding } from "@/lib/holdings";
import { dailyMove, lastSeenText, YEAR_SESSIONS, yearRange } from "@/lib/stock-stats";

import { Quote, YearRangeBar } from "./Quote";
import styles from "./Watchlist.module.css";

const SPARK_HEIGHT = 92;

interface WatchRowProps {
  stock: StockStatistic;
  decision?: StrategyMonitorStock;
  holding?: Holding;
  /** 持股是否已經載入；還沒載入時不能說「沒有持股」。 */
  holdingKnown: boolean;
  today: string;
}

/** 一檔追蹤標的。 */
export function WatchRow({ stock, decision, holding, holdingKnown, today }: WatchRowProps) {
  const { stock_id: stockId, stock_name: name } = stock;
  const { points, error } = useStockHistory(stockId);
  const view = useMemo(() => {
    if (!points || points.length < 2) return null;
    const recent = points.slice(-YEAR_SESSIONS);
    return { prices: recent.map((point) => point.price), last: recent[recent.length - 1], move: dailyMove(recent), range: yearRange(recent) };
  }, [points]);

  return (
    <Cell className={styles.row} role="group" aria-label={`${stockId} ${name}`}>
      <div className={styles.quote}>
        <header className={styles.head}>
          <h2>
            <Link href={`/stocks/${stockId}`}>
              {stockId}
              <span>{name}</span>
            </Link>
          </h2>
          {decision ? <RegimeTag bull={decision.status === "evaluated" ? decision.bull : null} /> : null}
        </header>
        <Quote price={view?.last.price ?? stock.today_price} move={view?.move ?? null} date={view?.last.date} today={today} />
        <p className={styles.more}>
          <Link href={`/stocks/${stockId}`}>看走勢與買賣點</Link>
        </p>
      </div>

      <div className={styles.year}>
        {view ? (
          <>
            <Sparkline values={view.prices} height={SPARK_HEIGHT} label={`${stockId} 近一年的收盤價走勢`} />
            {view.range ? <YearRangeBar range={view.range} today={today} /> : null}
          </>
        ) : error || points ? (
          <p className={styles.none}>{error ? "走勢暫時載入不了，系統會自動再試。" : "還沒有走勢資料。"}</p>
        ) : (
          <ChartSkeleton height={SPARK_HEIGHT + 40} />
        )}
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>上次比現在便宜</dt>
          <dd>{lastSeenText(stock.lower_point_days)}</dd>
        </div>
        <div>
          <dt>上次比現在貴</dt>
          <dd>{lastSeenText(stock.upper_point_days)}</dd>
        </div>
        <div>
          <dt>持有</dt>
          <dd>
            {holding ? (
              <>
                {formatShares(holding.shares)} 股<small>均價 {formatNumber(holding.averageCost)}</small>
              </>
            ) : holdingKnown ? (
              "沒有持股"
            ) : (
              "—"
            )}
          </dd>
        </div>
        {holding ? (
          <div>
            <dt>帳面報酬率</dt>
            <dd>
              <Trend of={holding.profitLoss}>{formatPercent(holding.profitRate)}</Trend>
            </dd>
          </div>
        ) : null}
      </dl>
    </Cell>
  );
}
