"use client";

import { useCallback, useMemo, useState } from "react";

import { ColumnChart, type Column } from "@/components/charts/ColumnChart";
import { LoadError, MessageState, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Figure, FigureRow } from "@/components/ui/Figure";
import { Page } from "@/components/ui/Page";
import { Segmented } from "@/components/ui/Segmented";
import { Cell, Sheet } from "@/components/ui/Sheet";
import { Trend } from "@/components/ui/Trend";
import { useMoney } from "@/hooks/useMoney";
import { useRealized } from "@/hooks/usePortfolio";
import { useStrategyMonitorDates } from "@/hooks/useStrategyMonitor";
import { formatCompactAmount, formatPercent, formatPercentPlain } from "@/lib/format";
import { exitSentence } from "@/lib/narrative";
import { exitStats, groupExits, ruleLookup, type Exit } from "@/lib/trades";

import { exitRowId, ExitTable } from "./ExitTable";
import styles from "./Realized.module.css";

const ALL = "all";

type Measure = "amount" | "rate";

const MEASURES = [
  { value: "amount", label: "金額" },
  { value: "rate", label: "報酬率" },
] as const satisfies readonly { value: Measure; label: string }[];

const formatAmountTick = (value: number) => formatCompactAmount(value);
const formatRateTick = (value: number) => `${formatCompactAmount(value)}%`;

/** 已實現損益頁：先說賺賠次數，再用柱狀圖看每次出場的大小，最後逐次列出；柱子與表格連動。 */
export function Realized() {
  const money = useMoney();
  const { rows, error, isValidating, refresh } = useRealized();
  const { dates } = useStrategyMonitorDates("");
  const [stock, setStock] = useState(ALL);
  const [measure, setMeasure] = useState<Measure>("amount");
  const [openId, setOpenId] = useState<string | null>(null);

  const exits = useMemo(() => (rows ? groupExits(rows, dates?.entries) : undefined), [rows, dates?.entries]);
  const ruleOf = useMemo(() => ruleLookup(dates?.entries), [dates?.entries]);
  const stockIds = useMemo(() => [...new Set((exits ?? []).map((exit) => exit.stockId))].sort(), [exits]);
  const shown = useMemo(
    () => (exits ?? []).filter((exit) => stock === ALL || exit.stockId === stock),
    [exits, stock],
  );
  const stats = useMemo(() => exitStats(shown), [shown]);
  const columns = useMemo(() => toColumns(shown, measure, money), [shown, measure, money]);

  const toggle = useCallback((id: string) => setOpenId((current) => (current === id ? null : id)), []);
  const reveal = useCallback((id: string) => {
    setOpenId(id);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(exitRowId(id))?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }, []);

  if (!exits) {
    return (
      <Page title="已實現損益">
        <Sheet>
          <Cell>
            {error ? (
              <LoadError title="無法載入賣出紀錄" busy={isValidating} onRetry={refresh} />
            ) : (
              <Skeleton lines={8} label="載入賣出紀錄" />
            )}
          </Cell>
        </Sheet>
      </Page>
    );
  }

  if (exits.length === 0) {
    return (
      <Page title="已實現損益">
        <Sheet>
          <Cell>
            <MessageState title="還沒有賣出過" description="第一次停利或減碼之後，這裡會列出每次賣出的損益。" />
          </Cell>
        </Sheet>
      </Page>
    );
  }

  return (
    <Page
      title="已實現損益"
      lead={exitSentence(exitStats(exits))}
      aside={
        stockIds.length > 1 ? (
          <Segmented
            label="股票篩選"
            options={[{ value: ALL, label: "全部" }, ...stockIds.map((id) => ({ value: id, label: id }))]}
            value={stock}
            onChange={setStock}
          />
        ) : undefined
      }
    >
      {error ? <StaleNotice>更新失敗，目前顯示的是上次取得的資料；系統會自動再試。</StaleNotice> : null}

      <Sheet>
        <Cell className={styles.totals}>
          <FigureRow label="出場成績">
            <Figure
              label="合計損益"
              value={<Trend of={stats.profitLoss}>{money.signed(stats.profitLoss)}</Trend>}
              note={`報酬率 ${formatPercent(stats.profitRate)}，成本合計 ${money.amount(stats.cost)}`}
            />
            <Figure
              label="賺錢的次數"
              value={`${stats.wins} 次`}
              note={stats.count > 0 ? `占 ${stats.count} 次的 ${formatPercentPlain((stats.wins / stats.count) * 100, 0)}` : undefined}
            />
            <Figure
              label="賺的平均"
              value={<Trend of={stats.averageWin}>{formatPercent(stats.averageWin, 1)}</Trend>}
              note={extremeNote("最多", stats.best, money.signed)}
            />
            <Figure
              label="賠的平均"
              value={<Trend of={stats.averageLoss}>{formatPercent(stats.averageLoss, 1)}</Trend>}
              note={extremeNote("最多", stats.worst, money.signed)}
            />
          </FigureRow>
        </Cell>

        <Cell
          id="chart"
          title="每次賣出的損益"
          meta="由舊到新，點柱子看那一次"
          actions={<Segmented label="柱狀圖單位" options={MEASURES} value={measure} onChange={setMeasure} />}
        >
          <ColumnChart
            label={`每次賣出的損益，共 ${stats.count} 次，${stats.wins} 次賺錢；逐次數字列在下方表格`}
            columns={columns}
            height={236}
            formatTick={measure === "amount" ? formatAmountTick : formatRateTick}
            activeKey={openId}
            onSelect={reveal}
          />
        </Cell>

        <Cell id="exits" title="賣出紀錄" meta={`${stats.count} 次，展開看當時賣掉的批次`} flush>
          <ExitTable exits={shown} openId={openId} onToggle={toggle} ruleOf={ruleOf} />
        </Cell>
      </Sheet>
    </Page>
  );
}

/** 由舊到新的柱子；每年第一次賣出的位置標上年份。 */
function toColumns(exits: readonly Exit[], measure: Measure, money: ReturnType<typeof useMoney>): Column[] {
  let year = "";
  return [...exits].reverse().map((exit) => {
    const current = exit.date.slice(0, 4);
    const tick = current === year ? undefined : current;
    year = current;
    return {
      key: exit.id,
      value: measure === "amount" ? exit.profitLoss * money.scale : exit.profitRate,
      title: `${exit.date} ${exit.stockId}`,
      text: `${money.signed(exit.profitLoss)}（${formatPercent(exit.profitRate, 1)}）`,
      tick,
    };
  });
}

/** 賺最多或賠最多的那一次；方向不對（例如從來沒賠過）時不寫。 */
function extremeNote(word: string, exit: Exit | null, signed: (value: number) => string): string | undefined {
  if (!exit) return undefined;
  return `${word}一次 ${signed(exit.profitLoss)}`;
}
