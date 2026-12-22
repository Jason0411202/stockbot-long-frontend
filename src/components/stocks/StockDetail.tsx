"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { PriceLadder } from "@/components/strategy/PriceLadder";
import { ChartSkeleton, LoadError, MessageState, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Figure, FigureRow } from "@/components/ui/Figure";
import { Page } from "@/components/ui/Page";
import { RegimeTag } from "@/components/ui/Seal";
import { Segmented, SegmentedLinks } from "@/components/ui/Segmented";
import { Cell, Sheet } from "@/components/ui/Sheet";
import { Trend } from "@/components/ui/Trend";
import { useLatestDecisions } from "@/hooks/useLatestDecisions";
import { useMoney } from "@/hooks/useMoney";
import { useRealized, useUnrealized } from "@/hooks/usePortfolio";
import { useStockHistory, useStockStatistics } from "@/hooks/useStocks";
import { useStrategyDefinition, useStrategyMonitorDates } from "@/hooks/useStrategyMonitor";
import { useToday } from "@/hooks/useToday";
import { dayLabel } from "@/lib/dates";
import { formatNumber, formatPercent, formatShares } from "@/lib/format";
import { groupHoldings } from "@/lib/holdings";
import { stopLevel } from "@/lib/levels";
import { quoteSentence } from "@/lib/narrative";
import { rangeStart, TIME_RANGES, type TimeRange } from "@/lib/ranges";
import { dailyMove, parseDays, yearRange } from "@/lib/stock-stats";
import { collectTrades, exitStats, groupExits } from "@/lib/trades";

import { YearRangeBar } from "./Quote";
import { StockChart } from "./StockChart";
import styles from "./StockDetail.module.css";
import { StockTrades } from "./StockTrades";

/** 個股頁：現價與部位、走勢與買賣點、關鍵價位，最後是所選期間的買賣紀錄。 */
export function StockDetail({ stockId }: { stockId: string }) {
  const today = useToday();
  const money = useMoney();
  const [range, setRange] = useState<TimeRange>("1y");
  const { points, error, isValidating, refresh } = useStockHistory(stockId);
  const { rows: tracked } = useStockStatistics();
  const { rows: unrealized } = useUnrealized();
  const { rows: realized } = useRealized();
  const { dates } = useStrategyMonitorDates("");
  const { definition } = useStrategyDefinition();
  const decision = useLatestDecisions().get(stockId);

  const ledger = useMemo(() => {
    if (!unrealized || !realized) return null;
    const lots = unrealized.filter((row) => row.stock_id === stockId);
    const sold = realized.filter((row) => row.stock_id === stockId);
    return {
      holding: groupHoldings(lots)[0],
      trades: collectTrades(lots, sold, dates?.entries),
      openDates: new Set(lots.map((lot) => lot.transaction_date)),
      exits: exitStats(groupExits(sold)),
    };
  }, [unrealized, realized, dates?.entries, stockId]);

  const maWindow = useMemo(() => {
    const column = definition?.stocks.indexOf(stockId) ?? -1;
    return parseDays(definition?.params.find((param) => param.id === "regime_ma_window")?.values[column]);
  }, [definition, stockId]);

  const name = tracked?.find((row) => row.stock_id === stockId)?.stock_name;
  const title = (
    <span className={styles.title}>
      <span className="num">{stockId}</span>
      {name ? <small>{name}</small> : null}
      {decision ? <RegimeTag bull={decision.status === "evaluated" ? decision.bull : null} /> : null}
    </span>
  );
  const switcher =
    tracked && tracked.length > 1 ? (
      <SegmentedLinks
        label="切換股票"
        options={tracked.map((row) => ({ href: `/stocks/${row.stock_id}`, label: row.stock_id, current: row.stock_id === stockId }))}
      />
    ) : undefined;

  if (!points || points.length === 0) {
    return (
      <Page title={title} aside={switcher}>
        <Sheet>
          <Cell>
            {points ? (
              <MessageState
                title="查無此股票的歷史資料"
                description={
                  <>
                    系統沒有追蹤 {stockId}，或行情還沒下載完成。可以從<Link href="/stock_statistic_data">追蹤標的</Link>選一檔。
                  </>
                }
              />
            ) : error ? (
              <LoadError title="無法載入歷史股價" busy={isValidating} onRetry={refresh} />
            ) : (
              <>
                <Skeleton lines={3} label="載入歷史股價" />
                <ChartSkeleton height={360} />
              </>
            )}
          </Cell>
        </Sheet>
      </Page>
    );
  }

  const last = points[points.length - 1];
  const move = dailyMove(points);
  const year = yearRange(points);
  const holding = ledger?.holding;
  const stop = stopLevel(decision?.levels);
  const from = rangeStart(last.date, range);
  const trades = ledger?.trades.filter((trade) => trade.date >= from);
  const hasLevels = Boolean(decision?.levels?.length);

  return (
    <Page
      title={title}
      lead={quoteSentence({ date: last.date, price: last.price, rate: move?.rate ?? null, high: year?.high.price ?? last.price }, today)}
      aside={switcher}
    >
      {error ? <StaleNotice>更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice> : null}

      <Sheet>
        <Cell className={styles.flush}>
          <FigureRow label={`${stockId} 摘要`}>
            <Figure
              label="收盤價"
              value={formatNumber(last.price)}
              note={
                move ? (
                  <Trend of={move.amount}>
                    {move.amount > 0 ? "+" : ""}
                    {formatNumber(move.amount)}（{formatPercent(move.rate)}）
                  </Trend>
                ) : (
                  dayLabel(last.date, today)
                )
              }
            />
            <Figure
              label="目前持有"
              value={!ledger ? "—" : holding ? `${formatShares(holding.shares)} 股` : "沒有"}
              note={holding ? `均價 ${formatNumber(holding.averageCost)}` : undefined}
            />
            <Figure
              label="未實現損益"
              value={holding ? <Trend of={holding.profitLoss}>{money.signed(holding.profitLoss)}</Trend> : "—"}
              note={holding ? <Trend of={holding.profitLoss}>{formatPercent(holding.profitRate)}</Trend> : undefined}
            />
            <Figure
              label="已實現損益"
              value={ledger && ledger.exits.count > 0 ? <Trend of={ledger.exits.profitLoss}>{money.signed(ledger.exits.profitLoss)}</Trend> : "—"}
              note={ledger && ledger.exits.count > 0 ? `賣出 ${ledger.exits.count} 次，${ledger.exits.wins} 次賺錢` : undefined}
            />
          </FigureRow>
        </Cell>

        <Cell
          id="chart"
          span={hasLevels ? 8 : 12}
          title="收盤價與買賣點"
          actions={<Segmented label="時間範圍" options={TIME_RANGES} value={range} onChange={setRange} />}
        >
          <StockChart
            stockId={stockId}
            points={points}
            range={range}
            trades={ledger?.trades ?? []}
            openDates={ledger?.openDates ?? new Set()}
            maWindow={maWindow}
            stop={stop?.price}
          />
        </Cell>

        {hasLevels ? (
          <Cell id="levels" span={4} title="關鍵價位" meta={`${dayLabel(last.date, today)}收盤 ${formatNumber(last.price)}`}>
            <PriceLadder stockId={stockId} levels={decision?.levels ?? []} price={last.price} priceLabel="收盤" />
            {year ? (
              <div className={styles.year}>
                <h3>近一年的位置</h3>
                <YearRangeBar range={year} today={today} />
              </div>
            ) : null}
          </Cell>
        ) : null}

        <Cell id="trades" title="買賣紀錄" meta={trades ? tradesMeta(trades, range) : undefined} flush>
          {trades ? <StockTrades key={range} trades={trades} openDates={ledger?.openDates ?? new Set()} /> : <Skeleton lines={5} label="載入買賣紀錄" />}
        </Cell>
      </Sheet>
    </Page>
  );
}

/** 例：近 1 年買 12 次、賣 3 次。 */
function tradesMeta(trades: readonly { side: "buy" | "sell" }[], range: TimeRange): string {
  const buys = trades.filter((trade) => trade.side === "buy").length;
  const label = TIME_RANGES.find((option) => option.value === range)?.label ?? "";
  const lead = range === "all" ? "全部期間" : `近 ${label.replace(/^(\d+)/, "$1 ")}`;
  return `${lead}買 ${buys} 次、賣 ${trades.length - buys} 次`;
}
