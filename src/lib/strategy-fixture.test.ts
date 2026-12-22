import { describe, expect, it } from "vitest";

import {
  BUY_DATE,
  HISTORY_DATES,
  LATEST_DATE,
  PROBE_DATE,
  makeEmptyReplayHistory,
  makeLongStrategyMonitorHistory,
  makeReplayHistory,
  makeStrategyDefinition,
  makeStrategyMonitor,
  makeStrategyMonitorHistory,
  makeUnavailableStockMonitor,
} from "../../e2e/strategy-fixture";
import { isReplaying, summaryParts } from "./strategy-history";
import { buildPseudocodeRows } from "./strategy-path";

/** 這份測試守住 e2e／本機 mock 使用的 fixture 確實遵守後端契約，避免前端只對著不合理的假資料通過。 */
describe("策略監控 fixture 符合後端契約", () => {
  const definition = makeStrategyDefinition();
  const lineIds = new Set(definition.lines.map((line) => line.id).filter(Boolean));

  it("策略定義：兩檔股票、參數與共用設定、名詞完整，規則 id 不重複", () => {
    expect(definition.stocks).toEqual(["00631L", "00830"]);
    expect(definition.name).toBe("牛熊階梯策略");
    expect(definition.intro).toHaveLength(2);
    expect(definition.params).toHaveLength(9);
    expect(definition.params.every((param) => param.values.length === definition.stocks.length)).toBe(true);
    expect(definition.shared).toHaveLength(8);
    expect(definition.glossary).toHaveLength(11);
    expect(lineIds.size).toBe(definition.lines.filter((line) => line.id).length);
    // 縮排只會逐層加深，沒有跳層。
    definition.lines.forEach((line, index) => {
      const previous = definition.lines[index - 1];
      expect(line.depth).toBeLessThanOrEqual(previous ? previous.depth + 1 : 0);
    });
  });

  it("30 個決策日，清單由新到舊，首尾日期、total 與處理進度一致", () => {
    const history = makeStrategyMonitorHistory();
    expect(history.entries).toHaveLength(30);
    expect(history.total).toBe(30);
    expect(history.entries.map((entry) => entry.decision_date)).toEqual([...HISTORY_DATES].reverse());
    expect(history.newest_date).toBe(LATEST_DATE);
    expect(history.oldest_date).toBe(HISTORY_DATES[0]);
    expect(history.last_processed_date).toBe(LATEST_DATE);
    expect(isReplaying(history)).toBe(false);
    // 有買賣的日子：10-12、10-26、11-09 的 00631L 一般買進，10-14 的 00830 試單，11-20 的 00830 停利出場。
    expect(history.entries.filter((entry) => !entry.idle)).toHaveLength(5);
    expect(history.entries.every((entry) => summaryParts(entry.summary).length === 2)).toBe(true);
  });

  it("清單的 idle 與 actions 對得上當天快照的成交委託（依追蹤順序）", () => {
    for (const entry of makeStrategyMonitorHistory().entries) {
      const orders = makeStrategyMonitor(entry.decision_date).stocks.flatMap((stock) =>
        stock.order ? [{ stock_id: stock.stock_id, side: stock.order.side, rule: stock.order.rule }] : [],
      );
      expect(entry.actions).toEqual(orders);
      expect(entry.idle).toBe(orders.length === 0);
      // 摘要每個片段都提到一檔股票；有成交的片段依 actions 上色。
      for (const part of summaryParts(entry.summary, entry.actions)) {
        const action = entry.actions.find((candidate) => part.text.includes(candidate.stock_id));
        expect(part.kind).toBe(action ? action.side : "none");
      }
    }
    const stop = makeStrategyMonitorHistory().entries[0];
    expect(stop.actions).toEqual([{ stock_id: "00830", side: "sell", rule: "sell.stop" }]);
    expect(summaryParts(stop.summary, stop.actions).map((part) => part.kind)).toEqual(["none", "sell"]);
  });

  it("limit 只取最新 N 筆，total 與最新、最舊日期仍是全部的", () => {
    const recent = makeStrategyMonitorHistory(5);
    expect(recent.entries.map((entry) => entry.decision_date)).toEqual([...HISTORY_DATES].reverse().slice(0, 5));
    expect(recent.total).toBe(30);
    expect(recent.newest_date).toBe(LATEST_DATE);
    expect(recent.oldest_date).toBe(HISTORY_DATES[0]);
    expect(makeStrategyMonitorHistory(100).entries).toHaveLength(30);
  });

  it("長清單：1,800 筆由新到舊、日期不重複、前 30 筆就是真實決策日，limit 仍回報完整 total", () => {
    const long = makeLongStrategyMonitorHistory();
    expect(long.entries).toHaveLength(1800);
    expect(long.total).toBe(1800);
    const dates = long.entries.map((entry) => entry.decision_date);
    expect(new Set(dates).size).toBe(1800);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(dates.slice(0, 30)).toEqual([...HISTORY_DATES].reverse());
    expect(long.entries.slice(30).every((entry) => entry.idle && entry.actions.length === 0)).toBe(true);
    expect(long.oldest_date).toBe(dates[1799]);

    const recent = makeLongStrategyMonitorHistory(1800, 30);
    expect(recent.entries).toHaveLength(30);
    expect(recent.total).toBe(1800);
    expect(recent.oldest_date).toBe(dates[1799]);
  });

  it("每一天的快照：schema 2、帳戶金額相符、路徑規則都在定義內、成交委託對得上路徑與帳戶", () => {
    for (const date of HISTORY_DATES) {
      const snapshot = makeStrategyMonitor(date);
      expect(snapshot.schema_version).toBe(2);
      expect(snapshot.decision_date).toBe(date);
      expect(snapshot.decision_price_basis).toBe("open");
      expect(snapshot.indicator_date < date).toBe(true);

      // 開盤資產 = 決策後現金 + 決策後持股市值；現金變動 = 賣出收入 − 買進支出。
      const { account } = snapshot;
      expect(account.cash_after + account.holding_value_after).toBeCloseTo(account.equity, 2);
      const orders = snapshot.stocks.flatMap((stock) => (stock.order ? [stock.order] : []));
      const net = orders.reduce((sum, order) => sum + (order.side === "sell" ? order.amount : -order.amount), 0);
      expect(account.cash_after - account.cash_before).toBeCloseTo(net, 2);

      for (const stock of snapshot.stocks) {
        for (const step of stock.path) {
          expect(lineIds.has(step.line)).toBe(true);
          expect(["yes", "no", "skip"]).toContain(step.status);
        }
        // 同一條規則在路徑中只出現一次。
        expect(new Set(stock.path.map((step) => step.line)).size).toBe(stock.path.length);
        // 文字裡不放金額（前端的金額倍率只縮放數值欄位，縮放不了文字）。
        const texts = [stock.headline, ...stock.path.map((step) => step.detail), ...stock.state.flatMap((item) => [item.value, item.note])];
        expect(texts.filter((text) => text.includes("$"))).toEqual([]);
        // headline 不帶市況前綴：成交時是規則說明，沒成交時是「不動作：原因」。
        expect(stock.headline).not.toMatch(/^(多頭|空頭)\s*·/);
        if (!stock.order) expect(stock.headline.startsWith("不動作：")).toBe(true);
        if (stock.order) {
          const fired = stock.path.find((step) => step.line === stock.order!.rule);
          expect(fired?.status).toBe("yes");
          expect(Number.isInteger(stock.order.tier) && stock.order.tier >= 0 && stock.order.tier <= 6).toBe(true);
          expect(stock.order.tag).not.toBe("");
          expect(stock.order.amount).toBeCloseTo(stock.order.shares * stock.order.price, 2);
          expect(stock.order.price).toBe(stock.decision_price);
        }
      }

      // 關鍵價位由高到低、代號不重複；有持股才有停利線，已經試過的階不再列出。
      for (const stock of snapshot.stocks) {
        const levels = stock.levels ?? [];
        const prices = levels.map((level) => level.price);
        expect(prices).toEqual([...prices].sort((a, b) => b - a));
        expect(new Set(levels.map((level) => level.id)).size).toBe(levels.length);
        const held = !stock.state.find((item) => item.id === "holding")!.value.startsWith("0 股");
        expect(levels.some((level) => level.id === "stop")).toBe(held);
        expect(levels.filter((level) => level.note.includes("$"))).toEqual([]);
      }

      // 兩檔的狀態 id 與順序一致，頁面才能跨股票對齊。
      const stateIds = snapshot.stocks.map((stock) => stock.state.map((item) => item.id));
      expect(stateIds[1]).toEqual(stateIds[0]);
    }
  });

  it("三個重點日：最新日 00830 停利出場、10-14 試單、11-09 00631L 一般買進", () => {
    const stop = makeStrategyMonitor(LATEST_DATE);
    expect(stop.stocks[0].order).toBeNull();
    expect(stop.stocks[1].order).toMatchObject({ side: "sell", rule: "sell.stop", tag: "stop:bear", shares: 2447 });
    expect(stop.execution_mode).toBe("live");

    const probe = makeStrategyMonitor(PROBE_DATE);
    expect(probe.stocks[1].order).toMatchObject({ side: "buy", rule: "buy.bear.probe", tag: "ladder:T1", tier: 1 });
    expect(probe.stocks[0].order).toBeNull();
    expect(probe.execution_mode).toBe("catchup");
    expect(probe.stocks[1].levels?.map((level) => level.id)).toEqual(["high", "regime", "entry", "stop", "tier2", "tier3", "tier4", "tier5", "tier6"]);

    const buy = makeStrategyMonitor(BUY_DATE);
    expect(buy.stocks[0].order).toMatchObject({ side: "buy", rule: "buy.bull.regular", tag: "buy:bull" });
    expect(buy.stocks[1].order).toBeNull();
  });

  it("用 fixture 路徑算出的虛擬碼：停利日兩檔標記不同，買進分支只有多頭股走到", () => {
    const stop = makeStrategyMonitor(LATEST_DATE);
    const rows = buildPseudocodeRows(definition.lines, stop.stocks);
    const byId = (id: string) => rows.find((row) => row.line.id === id)!;
    expect(byId("sell.stop").marks.map((mark) => mark.mark)).toEqual(["no", "yes"]);
    expect(byId("sell.stop").fired).toBe("sell");
    expect(byId("buy.bear.probe").reached).toBe(false);
    expect(byId("buy.bull.regular").reached).toBe(true);
    expect(byId("limits").reached).toBe(false);

    const probe = makeStrategyMonitor(PROBE_DATE);
    const probeRows = buildPseudocodeRows(definition.lines, probe.stocks);
    expect(probeRows.find((row) => row.line.id === "buy.bear.probe")!.fired).toBe("buy");
    expect(probeRows.find((row) => row.line.id === "limits")!.reached).toBe(true);
  });

  it("回放中與尚未開始的清單、沒有行情的快照", () => {
    const replay = makeReplayHistory("2026-10-30");
    expect(replay.newest_date).toBe("2026-10-30");
    expect(replay.last_processed_date).toBe("2026-10-30");
    expect(replay.latest_market_date).toBe(LATEST_DATE);
    expect(isReplaying(replay)).toBe(true);
    expect(replay.entries.every((entry) => entry.decision_date <= "2026-10-30")).toBe(true);

    expect(replay.total).toBe(replay.entries.length);
    expect(makeReplayHistory("2026-10-30", 3).entries).toHaveLength(3);
    expect(makeReplayHistory("2026-10-30", 3).total).toBe(replay.total);

    const empty = makeEmptyReplayHistory();
    expect(empty.entries).toEqual([]);
    expect(empty.total).toBe(0);
    expect(isReplaying(empty)).toBe(true);

    const unavailable = makeUnavailableStockMonitor();
    expect(unavailable.stocks[1]).toMatchObject({ status: "unavailable", decision_price: null, order: null, path: [], state: [], levels: [] });
    expect(unavailable.account.cash_after + unavailable.account.holding_value_after).toBeCloseTo(unavailable.account.equity, 2);
  });
});
