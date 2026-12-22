"use client";

import { useCallback, useState } from "react";

import { LoadError, Skeleton, StaleNotice } from "@/components/ui/feedback";
import { Page } from "@/components/ui/Page";
import { Cell, Sheet } from "@/components/ui/Sheet";
import {
  useStrategyDefinition,
  useStrategyMonitor,
  useStrategyMonitorDates,
  useStrategyMonitorHistory,
} from "@/hooks/useStrategyMonitor";
import { useToday } from "@/hooks/useToday";
import type { StrategyMonitor as Snapshot, StrategyMonitorHistory } from "@/lib/api/strategy-types";
import { dayLabel } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import {
  formatRecordedAt,
  historySignature,
  historyTotal,
  knownLatestDate,
  statusPill,
  toSelection,
} from "@/lib/strategy-history";
import { classifySnapshot } from "@/lib/strategy-monitor";
import { ALL_STOCKS } from "@/lib/strategy-path";

import { Glossary } from "./Glossary";
import { MonitorToolbar } from "./MonitorToolbar";
import { ParamsSection, SharedSettings } from "./ParamsSection";
import { PseudocodeSection, StockFilter } from "./PseudocodeSection";
import { RecentDecisions } from "./RecentDecisions";
import { SnapshotNotice } from "./SnapshotNotice";
import { StateSection } from "./StateSection";
import styles from "./StrategyMonitor.module.css";
import { TodayContent } from "./TodaySection";

/** 平滑捲動到頁內區塊；使用者偏好減少動態時直接跳過去。 */
function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/**
 * 策略監控頁：左上是選定那天的決策，右上是最近的決策（點一列就切換），
 * 往下是逐條規則的判斷過程、目前狀態、參數設定與名詞解釋。
 * 策略定義、決策快照與決策日清單各自載入，任何一支失敗都不影響其他區塊；
 * 決策日清單分兩個請求：輪詢只取最近的一小段與處理進度，完整清單（日期下拉用）只在有新決策日時重抓。
 */
export function StrategyMonitor() {
  const today = useToday();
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

  const lead = "每個交易日開盤，系統依下面的規則自動決定買賣。";

  // 後端資料版本與前端不相容：只顯示說明，不嘗試渲染其他內容。
  if (view.kind === "incompatible") {
    return (
      <Page title="策略監控" lead={lead}>
        <SnapshotNotice view={view} retrying={monitor.isValidating} onRetry={retryMonitor} onLatest={backToLatest} />
      </Page>
    );
  }

  const stockIds = snapshot?.stocks.map((stock) => stock.stock_id) ?? definition?.stocks ?? [];
  const activeFilter = stockIds.includes(filter) ? filter : ALL_STOCKS;
  const definitionNotice = definitionState.isLoading ? (
    <Skeleton lines={6} label="載入策略說明" />
  ) : (
    <LoadError
      title="無法載入策略說明"
      description="策略的規則與參數暫時讀不到，系統會自動再試；也可以現在重試。"
      busy={definitionState.isValidating}
      onRetry={retryDefinition}
    />
  );

  return (
    <Page
      title="策略監控"
      lead={lead}
      aside={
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
      }
    >
      {monitor.error && snapshot ? <StaleNotice>更新失敗，目前顯示的是上次取得的決策。</StaleNotice> : null}

      <Sheet>
        <Cell
          id="today"
          span={9}
          title={dayTitle(shownDate, today)}
          meta={snapshot ? snapshotMeta(snapshot) : undefined}
          flush={view.kind === "ready"}
          className={styles.today}
        >
          {view.kind === "ready" ? (
            <TodayContent account={view.snapshot.account} stocks={view.snapshot.stocks} onInspect={inspect} />
          ) : (
            <SnapshotNotice view={view} retrying={monitor.isValidating} onRetry={retryMonitor} onLatest={backToLatest} />
          )}
        </Cell>

        <Cell id="recent" span={3} title="最近的決策" meta={recentMeta(recent)} flush className={styles.recent}>
          <RecentDecisions
            history={recent}
            error={Boolean(recentState.error)}
            loading={recentState.isLoading}
            shownDate={shownDate}
            onSelect={selectFromList}
            onRetry={retryHistory}
          />
        </Cell>

        <Cell
          id="pseudocode"
          title="交易策略（虛擬碼）"
          meta={definition?.name}
          actions={stockIds.length > 1 ? <StockFilter stocks={stockIds} value={activeFilter} onChange={setFilter} /> : null}
          flush={Boolean(definition)}
        >
          {definition ? (
            <PseudocodeSection definition={definition} stocks={snapshot?.stocks ?? []} filter={activeFilter} />
          ) : (
            definitionNotice
          )}
        </Cell>

        {snapshot ? (
          <Cell id="state" span={6} title="目前狀態" meta="決策之後">
            <StateSection stocks={snapshot.stocks} />
          </Cell>
        ) : null}

        <Cell id="params" span={snapshot ? 6 : 12} title="參數設定">
          {definition ? <ParamsSection definition={definition} /> : definitionNotice}
        </Cell>

        {definition && definition.shared.length > 0 ? (
          <Cell id="shared" title="共用設定" meta="每一檔都相同">
            <SharedSettings items={definition.shared} />
          </Cell>
        ) : null}

        {definition && definition.glossary.length > 0 ? (
          <Cell className={styles.glossary}>
            <Glossary entries={definition.glossary} />
          </Cell>
        ) : null}
      </Sheet>

      {definition ? (
        <p className={styles.version} title={definition.strategy_version}>
          {definition.name} · 版本 {shortVersion(definition.strategy_version)}
        </p>
      ) : null}
    </Page>
  );
}

/** 第一格的標題；還不知道是哪一天時先不提日期。 */
function dayTitle(date: string, today: string): string {
  if (!date || !today) return "今天做了什麼";
  const day = dayLabel(date, today);
  return day === "今天" ? "今天做了什麼" : `${day} 做了什麼`;
}

/** 決策用到哪一天的資料、什麼時候記錄的。 */
function snapshotMeta(snapshot: Snapshot): string {
  const parts = [
    `${snapshot.decision_date} 開盤決策`,
    `指標用到 ${snapshot.indicator_date} 收盤`,
    `記錄於 ${formatRecordedAt(snapshot.recorded_at)}（台北）`,
  ];
  if (snapshot.execution_mode === "catchup") parts.push("回放補算");
  return parts.join(" · ");
}

/** 「最近的決策」標題旁的說明：只取了一小段時註明共有多少個決策日。 */
function recentMeta(history: StrategyMonitorHistory | undefined): string | undefined {
  if (!history || history.entries.length === 0) return undefined;
  const total = historyTotal(history);
  const count = history.entries.length;
  return total > count ? `近 ${formatNumber(count, 0)} 天，共 ${formatNumber(total, 0)} 天` : `共 ${formatNumber(total, 0)} 天`;
}

/** 版本由「程式碼 commit：設定雜湊」組成；commit 取前七碼就夠辨認。 */
function shortVersion(version: string): string {
  return version.replace(/^([0-9a-f]{7})[0-9a-f]+/, "$1");
}
