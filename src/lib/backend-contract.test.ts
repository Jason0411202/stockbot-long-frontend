/**
 * 契約測試：用後端依真實行情、由實際 formatter 產生的輸出核對前端。
 * e2e/backend-contract/ 的三個 JSON 是從 stockbot-long-backend 的 internal/dto/testdata/ 原封複製的
 * （來源 commit 6fc4ca1）；後端改版後重新複製，這份測試與 e2e/backend-contract.spec.ts 會指出前端該跟著改的地方。
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  isStrategyDefinition,
  isStrategyMonitor,
  isStrategyMonitorHistory,
  validateStrategyDefinition,
  validateStrategyMonitor,
  validateStrategyMonitorHistory,
} from "@/lib/api/strategy-guards";
import type {
  StrategyDefinition,
  StrategyMonitor,
  StrategyMonitorHistory,
} from "@/lib/api/strategy-types";

import {
  HISTORY_DATES,
  makeEmptyReplayHistory,
  makeLongStrategyMonitorHistory,
  makeReplayHistory,
  makeStrategyDefinition,
  makeStrategyMonitor,
  makeStrategyMonitorHistory,
  makeUnavailableStockMonitor,
} from "../../e2e/strategy-fixture";
import {
  formatRecordedAt,
  historySignature,
  historyTotal,
  statusPill,
  summaryParts,
} from "./strategy-history";
import { classifySnapshot } from "./strategy-monitor";
import { alignState, buildPseudocodeRows, splitHeadline, stripRegimePrefix } from "./strategy-path";

/** 讀取契約 JSON（原始內容，不經過任何轉換）。 */
function load(name: string): unknown {
  return JSON.parse(readFileSync(join(process.cwd(), "e2e", "backend-contract", name), "utf8"));
}

const definitionJson = load("strategy_definition.json");
const monitorJson = load("strategy_monitor_v2.json");
const historyJson = load("strategy_monitor_history.json");

/** 深拷貝成可任意修改的 JSON。 */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("後端實際輸出符合前端型別（嚴格：欄位不多也不少）", () => {
  it("策略定義", () => {
    expect(validateStrategyDefinition(definitionJson, true)).toEqual([]);
    expect(isStrategyDefinition(definitionJson)).toBe(true);
  });

  it("決策快照（schema 2）", () => {
    expect(validateStrategyMonitor(monitorJson, true)).toEqual([]);
    expect(isStrategyMonitor(monitorJson)).toBe(true);
  });

  it("決策日清單", () => {
    expect(validateStrategyMonitorHistory(historyJson, true)).toEqual([]);
    expect(isStrategyMonitorHistory(historyJson)).toBe(true);
  });
});

describe("契約檢查本身會抓到錯誤（避免檢查形同虛設）", () => {
  it("缺欄位、型別錯、列舉值錯、日期格式錯都會指出欄位路徑", () => {
    const monitor = clone(monitorJson) as StrategyMonitor;
    const broken = clone(monitor) as unknown as Record<string, unknown>;
    delete (broken.account as Record<string, unknown>).equity;
    (broken.stocks as Array<Record<string, unknown>>)[1].bull = "yes";
    ((broken.stocks as Array<Record<string, unknown>>)[1].order as Record<string, unknown>).shares = "250";
    ((broken.stocks as Array<Record<string, unknown>>)[0].path as Array<Record<string, unknown>>)[0].status = "maybe";
    broken.decision_date = "2026/11/18";
    broken.execution_mode = "paper";

    const problems = validateStrategyMonitor(broken);
    expect(problems.some((p) => p.startsWith("monitor.account.equity："))).toBe(true);
    expect(problems.some((p) => p.startsWith("monitor.stocks[1].bull："))).toBe(true);
    expect(problems.some((p) => p.startsWith("monitor.stocks[1].order.shares："))).toBe(true);
    expect(problems.some((p) => p.startsWith("monitor.stocks[0].path[0].status："))).toBe(true);
    expect(problems.some((p) => p.startsWith("monitor.decision_date："))).toBe(true);
    expect(problems.some((p) => p.startsWith("monitor.execution_mode："))).toBe(true);
    expect(isStrategyMonitor(broken)).toBe(false);
  });

  it("定義與清單：缺欄位、非陣列、型別錯", () => {
    const definition = clone(definitionJson) as unknown as Record<string, unknown>;
    (definition.params as Array<Record<string, unknown>>)[0].values = "45 天";
    (definition.lines as Array<Record<string, unknown>>)[0].depth = "0";
    delete definition.glossary;
    const definitionProblems = validateStrategyDefinition(definition);
    expect(definitionProblems.some((p) => p.startsWith("definition.params[0].values："))).toBe(true);
    expect(definitionProblems.some((p) => p.startsWith("definition.lines[0].depth："))).toBe(true);
    expect(definitionProblems.some((p) => p.startsWith("definition.glossary："))).toBe(true);

    const history = clone(historyJson) as unknown as Record<string, unknown>;
    delete (history.entries as Array<Record<string, unknown>>)[0].idle;
    (history.entries as Array<Record<string, unknown>>)[1].actions = {};
    history.total = "1837";
    const historyProblems = validateStrategyMonitorHistory(history);
    expect(historyProblems.some((p) => p.startsWith("history.entries[0].idle："))).toBe(true);
    expect(historyProblems.some((p) => p.startsWith("history.entries[1].actions："))).toBe(true);
    expect(historyProblems.some((p) => p.startsWith("history.total："))).toBe(true);
  });

  it("嚴格模式才回報型別沒宣告的多餘欄位；非物件輸入也有說明", () => {
    const extra = clone(historyJson) as unknown as Record<string, unknown>;
    extra.next_cursor = "abc";
    expect(validateStrategyMonitorHistory(extra)).toEqual([]);
    expect(validateStrategyMonitorHistory(extra, true)).toEqual(["history.next_cursor：型別沒有宣告的欄位"]);
    expect(validateStrategyMonitor(null)).toEqual(["monitor：預期 object，實際 null"]);
    expect(validateStrategyDefinition([])).toEqual(["definition：預期 object，實際 array"]);
  });

  it("允許的變化不誤報：note 可省略、單檔沒有行情時價格為 null", () => {
    const definition = clone(definitionJson) as StrategyDefinition;
    delete (definition.params[0] as { note?: string }).note;
    expect(validateStrategyDefinition(definition, true)).toEqual([]);

    const monitor = clone(monitorJson) as StrategyMonitor;
    monitor.stocks[1].status = "unavailable";
    monitor.stocks[1].decision_price = null;
    monitor.stocks[1].order = null;
    expect(validateStrategyMonitor(monitor, true)).toEqual([]);
  });
});

describe("真實輸出的跨欄位一致性", () => {
  const definition = definitionJson as StrategyDefinition;
  const monitor = monitorJson as StrategyMonitor;
  const history = historyJson as StrategyMonitorHistory;
  const lineIds = new Set(definition.lines.map((line) => line.id).filter(Boolean));

  it("定義：兩檔股票、參數值與股票數對齊、規則 id 不重複、縮排逐層加深", () => {
    expect(definition.stocks).toEqual(["00631L", "00830"]);
    expect(definition.params.every((param) => param.values.length === definition.stocks.length)).toBe(true);
    expect(lineIds.size).toBe(definition.lines.filter((line) => line.id).length);
    definition.lines.forEach((line, index) => {
      expect(line.depth).toBeLessThanOrEqual(index === 0 ? 0 : definition.lines[index - 1].depth + 1);
    });
    // 每個沒有 id 的動作行都接在某條有 id 的規則底下。
    definition.lines.forEach((line, index) => {
      if (line.id === "") expect(definition.lines.slice(0, index).some((other) => other.id && other.depth < line.depth)).toBe(true);
    });
  });

  it("快照與定義：版本字串相同、股票與順序相同、路徑規則都在定義內且不重複", () => {
    expect(monitor.strategy_version).toBe(definition.strategy_version);
    expect(monitor.stocks.map((stock) => stock.stock_id)).toEqual(definition.stocks);
    for (const stock of monitor.stocks) {
      const lines = stock.path.map((step) => step.line);
      expect(lines.every((id) => lineIds.has(id))).toBe(true);
      expect(new Set(lines).size).toBe(lines.length);
      // 路徑依虛擬碼的順序排列。
      const order = [...lineIds];
      expect(lines.map((id) => order.indexOf(id))).toEqual([...lines.map((id) => order.indexOf(id))].sort((a, b) => a - b));
    }
  });

  it("帳戶金額相符，成交委託對得上路徑、價格與現金變動", () => {
    const { account } = monitor;
    expect(account.cash_after + account.holding_value_after).toBeCloseTo(account.equity, 2);
    const orders = monitor.stocks.flatMap((stock) => (stock.order ? [{ stock, order: stock.order }] : []));
    const net = orders.reduce((sum, { order }) => sum + (order.side === "sell" ? order.amount : -order.amount), 0);
    expect(account.cash_after - account.cash_before).toBeCloseTo(net, 2);
    for (const { stock, order } of orders) {
      expect(stock.path.find((step) => step.line === order.rule)?.status).toBe("yes");
      expect(order.amount).toBeCloseTo(order.shares * order.price, 2);
      expect(order.price).toBe(stock.decision_price);
    }
  });

  it("headline 不帶市況前綴：成交時是規則說明、沒成交時是「不動作：原因」", () => {
    for (const stock of monitor.stocks) {
      expect(stock.headline).not.toMatch(/^(多頭|空頭)\s*·/);
      expect(stripRegimePrefix(stock.headline)).toBe(stock.headline);
      if (!stock.order) expect(stock.headline.startsWith("不動作：")).toBe(true);
    }
    expect(splitHeadline(monitor.stocks[0].headline).lead).toBe("不動作");
    expect(splitHeadline(monitor.stocks[1].headline).lead).toBe("空頭一般買進");
  });

  it("兩檔的狀態 id 與順序一致，可以逐項對齊", () => {
    const ids = monitor.stocks.map((stock) => stock.state.map((item) => item.id));
    expect(ids[1]).toEqual(ids[0]);
    const rows = alignState(monitor.stocks);
    expect(rows.map((row) => row.id)).toEqual(["regime", "holding", "stop", "depth", "cooldown", "block", "regular", "entry"]);
    expect(rows.every((row) => row.cells.every((cell) => cell !== undefined))).toBe(true);
  });

  it("金額不放進文字：說明、狀態、headline、定義與共用設定都沒有貨幣符號（前端的金額倍率無法縮放文字）", () => {
    const monitorTexts = monitor.stocks.flatMap((stock) => [
      stock.headline,
      ...stock.path.map((step) => step.detail),
      ...stock.state.flatMap((item) => [item.value, item.note]),
    ]);
    const definitionTexts = [
      ...definition.intro,
      ...definition.lines.map((line) => line.text),
      ...definition.params.flatMap((param) => [...param.values, param.note ?? ""]),
      ...definition.shared.flatMap((item) => [item.label, item.value]),
      ...definition.glossary.flatMap((entry) => [entry.term, entry.meaning]),
    ];
    expect([...monitorTexts, ...definitionTexts].filter((text) => text.includes("$"))).toEqual([]);
    expect(definition.shared.find((item) => item.label === "起始資金")?.value).toBe("一次投入，之後不再加碼");
  });

  it("記錄時間：live 的決策記在決策日當天，回放的決策記在決策日之後", () => {
    expect(monitor.execution_mode).toBe("live");
    expect(monitor.recorded_at.slice(0, 10)).toBe(monitor.decision_date);
    for (const entry of history.entries) {
      expect(entry.recorded_at.slice(0, 10) >= entry.decision_date).toBe(true);
      if (entry.execution_mode === "live") expect(entry.recorded_at.slice(0, 10)).toBe(entry.decision_date);
    }
  });

  it("清單：由新到舊、idle 與 actions 一致、total 不小於筆數、日期與進度合理", () => {
    const dates = history.entries.map((entry) => entry.decision_date);
    expect([...dates].sort().reverse()).toEqual(dates);
    for (const entry of history.entries) {
      expect(entry.idle).toBe(entry.actions.length === 0);
      // 每筆成交動作的股票都出現在摘要裡，上色才對得到片段。
      for (const action of entry.actions) expect(entry.summary).toContain(action.stock_id);
    }
    expect(history.total).toBeGreaterThanOrEqual(history.entries.length);
    expect(history.newest_date).toBe(dates[0]);
    expect(history.oldest_date <= history.newest_date).toBe(true);
    expect(history.last_processed_date <= history.latest_market_date).toBe(true);
  });

  it("快照與清單互相對得上：最新決策日、成交動作與記錄時間", () => {
    const newest = history.entries[0];
    expect(monitor.decision_date).toBe(history.newest_date);
    expect(newest.decision_date).toBe(monitor.decision_date);
    expect(newest.actions).toEqual(
      monitor.stocks.flatMap((stock) =>
        stock.order ? [{ stock_id: stock.stock_id, side: stock.order.side, rule: stock.order.rule }] : [],
      ),
    );
    expect(newest.execution_mode).toBe(monitor.execution_mode);
    expect(newest.recorded_at).toBe(monitor.recorded_at);
    expect(monitor.indicator_date < monitor.decision_date).toBe(true);
  });
});

describe("前端對真實輸出的處理", () => {
  const definition = definitionJson as StrategyDefinition;
  const monitor = monitorJson as StrategyMonitor;
  const history = historyJson as StrategyMonitorHistory;

  it("快照不會被當成不相容或錯誤", () => {
    expect(classifySnapshot({ snapshot: monitor }, "")).toEqual({ kind: "ready", snapshot: monitor });
    expect(classifySnapshot({ snapshot: monitor }, monitor.decision_date)).toEqual({ kind: "ready", snapshot: monitor });
  });

  it("處理進度、決策日總數、記錄時間與清單簽名", () => {
    expect(statusPill(history)).toEqual({ tone: "ok", text: "已處理到 2026-11-18" });
    expect(historyTotal(history)).toBe(1837);
    expect(historySignature(history)).toBe("1837:2026-11-18");
    expect(formatRecordedAt(monitor.recorded_at)).toBe("11/18 09:15");
  });

  it("清單摘要依 actions 上色：買進、賣出各一，沒成交的檔不上色", () => {
    expect(summaryParts(history.entries[0].summary, history.entries[0].actions)).toEqual([
      { text: "00631L 不動作", kind: "none" },
      { text: "00830 空頭買進 250 股", kind: "buy" },
    ]);
    expect(summaryParts(history.entries[1].summary, history.entries[1].actions).map((part) => part.kind)).toEqual([
      "sell",
      "buy",
    ]);
    expect(history.entries.filter((entry) => !entry.idle)).toHaveLength(3);
  });

  it("虛擬碼標記、說明、變暗與觸發委託的判斷", () => {
    const rows = buildPseudocodeRows(definition.lines, monitor.stocks);
    const rule = (id: string) => rows.find((row) => row.line.id === id)!;
    const action = (text: string) => rows.find((row) => row.line.text === text)!;
    const marks = (id: string) => rule(id).marks.map((mark) => mark.mark);
    const details = (id: string) => rule(id).marks.map((mark) => mark.detail);

    expect(marks("regime.bull")).toEqual(["no", "no"]);
    expect(marks("regime.bear")).toEqual(["yes", "yes"]);
    expect(rule("regime.bull").marks.map((mark) => mark.stockId)).toEqual(["00631L", "00830"]);
    expect(details("regime.bull").every((detail) => detail.includes("日均線"))).toBe(true);

    // 00631L 沒有持股，賣出規則對它是略過；00830 有持股，兩條賣出規則都評估成不成立。
    expect(marks("sell.stop")).toEqual(["skip", "no"]);
    expect(marks("sell.trim")).toEqual(["skip", "no"]);
    expect(details("sell.stop")).toEqual(["沒有持股", "開盤 72.55 高於停利線 67.71"]);
    expect(details("sell.trim")).toEqual(["沒有持股", "今天沒有轉空頭"]);
    expect(rule("sell.stop").reached).toBe(true);
    expect(action("整檔賣出。").reached).toBe(false);
    expect(action("賣到剩空頭持股上限。").reached).toBe(false);

    // 多頭分支兩檔都沒走到；空頭分支：00631L 被封鎖、00830 一般買進成交。
    expect(marks("buy.bull")).toEqual(["skip", "skip"]);
    expect(rule("buy.bull").reached).toBe(false);
    expect(rule("buy.bull.regular").reached).toBe(false);
    expect(marks("buy.bear")).toEqual(["yes", "yes"]);
    expect(marks("buy.bear.probe")).toEqual(["no", "no"]);
    expect(marks("buy.bear.blocked")).toEqual(["yes", "no"]);
    expect(marks("buy.bear.regular")).toEqual(["skip", "yes"]);
    expect(action("不買。等跌到新的一階，或變回多頭。").reached).toBe(true);
    expect(rule("buy.bear.blocked").fired).toBeNull();
    expect(rule("buy.bear.regular").fired).toBe("buy");
    expect(rule("buy.bear.regular").marks.map((mark) => mark.fired)).toEqual([null, "buy"]);
    expect(action("用剩餘現金的 2% 買進。")).toMatchObject({ reached: true, fired: "buy" });
    expect(action("用剩餘現金的 2% 買進。").orders.map(({ stockId, order }) => [stockId, order.shares])).toEqual([["00830", 250]]);
    expect(details("buy.bear.regular")).toEqual(["", "買進 250 股"]);

    // 限制規則沒有任何一檔觸發：整組變暗；沒走到的路徑（00631L 沒有 limits 項目）顯示為略過。
    for (const id of ["limits.cap", "limits.target", "limits.daily", "limits.min"]) {
      expect(marks(id)).toEqual(["skip", "skip"]);
      expect(rule(id).reached).toBe(false);
    }
    expect(rule("limits").reached).toBe(false);
    expect(rule("sell").reached && rule("buy").reached && rule("regime").reached).toBe(true);
  });
});

describe("e2e 用的 mock 資料與真實輸出同樣遵守契約", () => {
  it("mock 的策略定義和後端真實定義一致（只差版本字串，note 缺省視同空字串）", () => {
    const real = definitionJson as StrategyDefinition;
    const mine = makeStrategyDefinition();
    const normalize = (definition: StrategyDefinition) => ({
      ...definition,
      strategy_version: "",
      params: definition.params.map((param) => ({ ...param, note: param.note ?? "" })),
    });
    expect(normalize(mine)).toEqual(normalize(real));
  });

  it("每個 mock 決策日、各種清單與沒有行情的快照都通過同一份嚴格檢查", () => {
    expect(validateStrategyDefinition(makeStrategyDefinition(), true)).toEqual([]);
    for (const date of HISTORY_DATES) expect(validateStrategyMonitor(makeStrategyMonitor(date), true)).toEqual([]);
    expect(validateStrategyMonitor(makeUnavailableStockMonitor(), true)).toEqual([]);
    for (const history of [
      makeStrategyMonitorHistory(),
      makeStrategyMonitorHistory(5),
      makeLongStrategyMonitorHistory(),
      makeLongStrategyMonitorHistory(1800, 30),
      makeReplayHistory("2026-10-30"),
      makeEmptyReplayHistory(),
    ]) {
      expect(validateStrategyMonitorHistory(history, true)).toEqual([]);
    }
  });
});
