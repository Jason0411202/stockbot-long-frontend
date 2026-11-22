"use client";

import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { MessageState, TableSkeleton } from "@/components/ui/feedback";
import {
  useStrategyDefinition,
  useStrategyMonitor,
  useStrategyMonitorDates,
  useStrategyMonitorHistory,
} from "@/hooks/useStrategyMonitor";
import {
  formatRecordedAt,
  historySignature,
  historyTotal,
  knownLatestDate,
  shortDate,
  statusPill,
  toSelection,
} from "@/lib/strategy-history";
import { classifySnapshot } from "@/lib/strategy-monitor";
import type { StrategyMonitorHistory } from "@/lib/api/strategy-types";
import { ALL_STOCKS } from "@/lib/strategy-path";

import { Glossary } from "./Glossary";
import { MonitorToolbar } from "./MonitorToolbar";
import { ParamsSection } from "./ParamsSection";
import { PseudocodeSection, StockFilter } from "./PseudocodeSection";
import { RecentDecisions } from "./RecentDecisions";
import { Section } from "./Section";
import { SnapshotNotice } from "./SnapshotNotice";
import { StateSection } from "./StateSection";
import { TodayContent } from "./TodaySection";
import styles from "./strategy.module.css";

/** 平滑捲動到頁內區塊；使用者偏好減少動態時直接跳過去。 */
function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/**
 * 策略監控頁：由上而下是日期工具列、今天做了什麼、交易策略虛擬碼、參數設定、目前狀態、
 * 最近的決策與名詞解釋。策略定義、決策快照與決策日清單各自載入，任何一支失敗都不影響其他區塊；
 * 決策日清單分兩個請求：輪詢只取最近的一小段與處理進度，完整清單（日期下拉用）只在有新決策日時重抓。
 */
export function StrategyMonitor() {
  // 空字串＝跟隨最新決策；其餘為使用者手動選定的過去日期。
  const [selectedDate, setSelectedDate] = useState("");
  const [filter, setFilter] = useState(ALL_STOCKS);

  const definitionState = useStrategyDefinition();
  const recentState = useStrategyMonitorHistory();
  const datesState = useStrategyMonitorDates(historySignature(recentState.history));
  const monitor = useStrategyMonitor(selectedDate);
  const { definition } = definitionState;
  const recent = recentState.history;
  const dates = datesState.dates;

  const view = classifySnapshot(monitor, selectedDate);
  const snapshot = view.kind === "ready" ? view.snapshot : undefined;

  // 處理進度與最新日以輪詢結果為準（失敗時退回完整清單）；日期下拉與前後一天用完整清單，沒載入時退回最近一段。
  const status = recent ?? dates;
  const newestDate = status?.newest_date ?? "";
  const navEntries = dates?.entries ?? recent?.entries ?? [];
  const historyError = (!recent && Boolean(recentState.error)) || (!dates && Boolean(datesState.error));

  // 顯示中的決策日：手動選定 > 最新快照 > 清單最新日。
  const shownDate = selectedDate || snapshot?.decision_date || newestDate;
  const latestKnown = knownLatestDate(newestDate, selectedDate ? "" : snapshot?.decision_date);
  const selectDate = useCallback(
    (date: string) => setSelectedDate(toSelection(date, latestKnown)),
    [latestKnown],
  );
  const selectFromList = useCallback(
    (date: string) => {
      selectDate(date);
      scrollToSection("today");
    },
    [selectDate],
  );
  const inspect = useCallback((stockId: string) => {
    setFilter(stockId);
    scrollToSection("pseudocode");
  }, []);

  const retryMonitor = () => void monitor.refresh().catch(() => undefined);
  const retryHistory = () => {
    void recentState.refresh().catch(() => undefined);
    void datesState.refresh().catch(() => undefined);
  };
  const retryDefinition = () => void definitionState.refresh().catch(() => undefined);
  const backToLatest = () => selectDate("");

  // 後端資料版本與前端不相容：只顯示說明，不嘗試渲染其他內容。
  if (view.kind === "incompatible") {
    return (
      <div className={styles.monitor}>
        <SnapshotNotice view={view} retrying={monitor.isValidating} onRetry={retryMonitor} onLatest={backToLatest} />
      </div>
    );
  }

  const stockIds = snapshot?.stocks.map((stock) => stock.stock_id) ?? definition?.stocks ?? [];
  const activeFilter = stockIds.includes(filter) ? filter : ALL_STOCKS;

  return (
    <div className={styles.monitor}>
      <MonitorToolbar
        entries={navEntries}
        newestDate={newestDate}
        pill={statusPill(status)}
        historyError={historyError}
        historyBusy={recentState.isValidating || datesState.isValidating}
        onRetryHistory={retryHistory}
        shownDate={shownDate}
        following={selectedDate === ""}
        onSelect={selectDate}
      />

      {monitor.error && snapshot ? (
        <div role="alert" className={styles.banner}>
          更新失敗，目前顯示的是上次取得的決策。
        </div>
      ) : null}

      <Section
        id="today"
        title={selectedDate ? `${shortDate(selectedDate)} 做了什麼` : "今天做了什麼"}
        meta={
          snapshot
            ? `${snapshot.decision_date} 開盤決策 · 指標用到 ${snapshot.indicator_date} 收盤 · 記錄於 ${formatRecordedAt(snapshot.recorded_at)}（台北）${snapshot.execution_mode === "catchup" ? " · 回放補算" : ""}`
            : undefined
        }
      >
        {view.kind === "ready" ? (
          <TodayContent account={view.snapshot.account} stocks={view.snapshot.stocks} onInspect={inspect} />
        ) : (
          <SnapshotNotice view={view} retrying={monitor.isValidating} onRetry={retryMonitor} onLatest={backToLatest} />
        )}
      </Section>

      <Section
        id="pseudocode"
        title="交易策略（虛擬碼）"
        meta={definition?.name}
        actions={stockIds.length > 1 ? <StockFilter stocks={stockIds} value={activeFilter} onChange={setFilter} /> : null}
      >
        {definition ? (
          <PseudocodeSection definition={definition} stocks={snapshot?.stocks ?? []} filter={activeFilter} />
        ) : (
          <DefinitionNotice loading={definitionState.isLoading} onRetry={retryDefinition} />
        )}
      </Section>

      <Section id="params" title="參數設定">
        {definition ? (
          <ParamsSection definition={definition} />
        ) : (
          <DefinitionNotice loading={definitionState.isLoading} onRetry={retryDefinition} />
        )}
      </Section>

      {snapshot ? (
        <Section id="state" title="目前狀態" meta="決策後的狀態">
          <StateSection stocks={snapshot.stocks} />
        </Section>
      ) : null}

      <Section id="recent" title="最近的決策" meta={recentMeta(recent)}>
        <RecentDecisions
          history={recent}
          error={Boolean(recentState.error)}
          loading={recentState.isLoading}
          shownDate={shownDate}
          onSelect={selectFromList}
          onRetry={retryHistory}
        />
      </Section>

      {definition ? <Glossary entries={definition.glossary} /> : null}

      {definition ? (
        <p className={styles.footnote}>
          {definition.name} · 版本 {definition.strategy_version} · 僅供模擬記帳，不構成投資建議
        </p>
      ) : null}
    </div>
  );
}

/** 「最近的決策」標題旁的說明：只取了一小段時註明共有多少個決策日。 */
function recentMeta(history: StrategyMonitorHistory | undefined): string | undefined {
  if (!history || history.entries.length === 0) return undefined;
  const total = historyTotal(history);
  const count = history.entries.length;
  const format = (value: number) => value.toLocaleString("zh-TW");
  return total > count ? `最近 ${format(count)} 個決策日（共 ${format(total)}）` : `共 ${format(total)} 個決策日`;
}

/** 策略定義尚未可用時的區塊內容：載入中顯示骨架，失敗則提供重試。 */
function DefinitionNotice({ loading, onRetry }: { loading: boolean; onRetry: () => void }) {
  if (loading) {
    return (
      <div role="status" aria-label="載入策略說明">
        <TableSkeleton rows={5} cols={3} />
      </div>
    );
  }
  return (
    <MessageState
      tone="error"
      title="無法載入策略說明"
      description="策略的虛擬碼與參數暫時讀不到，請稍後重試。"
      action={<Button onClick={onRetry}>重新載入</Button>}
    />
  );
}
