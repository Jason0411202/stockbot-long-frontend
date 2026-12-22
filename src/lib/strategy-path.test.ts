import { describe, expect, it } from "vitest";

import type {
  StepStatus,
  StrategyLine,
  StrategyMonitorStock,
  StrategyOrder,
  StrategyStateItem,
} from "@/lib/api/strategy-types";

import {
  ALL_STOCKS,
  alignState,
  buildPseudocodeRows,
  findStep,
  markOf,
  splitHeadline,
  stripRegimePrefix,
} from "./strategy-path";

/** 組一檔股票：path 以 [規則 id, 狀態, 說明] 表示。 */
function stock(
  id: string,
  path: Array<[string, StepStatus, string?]>,
  options: { order?: StrategyOrder | null; state?: StrategyStateItem[] } = {},
): StrategyMonitorStock {
  return {
    stock_id: id,
    status: "evaluated",
    decision_price: 100,
    bull: true,
    headline: "",
    order: options.order ?? null,
    path: path.map(([line, status, detail]) => ({ line, status, detail: detail ?? "" })),
    state: options.state ?? [],
  };
}

const LINES: StrategyLine[] = [
  { depth: 0, id: "sell", text: "二、賣" },
  { depth: 1, id: "sell.stop", text: "跌破停利線：" },
  { depth: 2, id: "", text: "整檔賣出。" },
  { depth: 1, id: "sell.trim", text: "翻空而且超過上限：" },
  { depth: 2, id: "", text: "賣到剩上限。" },
  { depth: 0, id: "buy", text: "三、買" },
  { depth: 1, id: "buy.bull", text: "多頭：" },
  { depth: 2, id: "buy.bull.regular", text: "間隔已滿：" },
  { depth: 3, id: "", text: "買進。" },
  { depth: 1, id: "buy.bear", text: "空頭：" },
  { depth: 0, id: "", text: "一行沒有 id 的頂層說明" },
];

const STOP_ORDER: StrategyOrder = { side: "sell", rule: "sell.stop", tag: "stop:bear", tier: 0, shares: 100, price: 20, amount: 2000 };
const BUY_ORDER: StrategyOrder = { side: "buy", rule: "buy.bull.regular", tag: "buy:bull", tier: 0, shares: 10, price: 100, amount: 1000 };

describe("markOf / findStep", () => {
  const a = stock("A", [["x", "yes"], ["y", "no"], ["z", "skip"]]);

  it("yes／no 直接對應，skip、沒走到與未知狀態都視為略過", () => {
    expect(markOf(findStep(a, "x"))).toBe("yes");
    expect(markOf(findStep(a, "y"))).toBe("no");
    expect(markOf(findStep(a, "z"))).toBe("skip");
    expect(markOf(findStep(a, "nope"))).toBe("skip");
    expect(markOf({ line: "q", status: "maybe" as StepStatus, detail: "" })).toBe("skip");
  });
});

describe("buildPseudocodeRows", () => {
  const trader = stock(
    "A",
    [
      ["sell.stop", "no", "開盤高於停利線"],
      ["sell.trim", "skip", "今天沒有轉空頭"],
      ["buy.bull", "yes"],
      ["buy.bull.regular", "yes", "已滿 14 天"],
      ["buy.bear", "skip"],
    ],
    { order: BUY_ORDER },
  );
  const stopper = stock("B", [["sell.stop", "yes", "跌破停利線"], ["sell.trim", "skip"]], { order: STOP_ORDER });

  it("每個股票一個標記，略過與沒走到的都是 skip；標題行不顯示標記", () => {
    const rows = buildPseudocodeRows(LINES, [trader, stopper]);
    const byId = (id: string) => rows.find((row) => row.line.id === id)!;
    expect(byId("sell.stop").marks.map((m) => [m.stockId, m.mark])).toEqual([["A", "no"], ["B", "yes"]]);
    expect(byId("sell.trim").marks.map((m) => m.mark)).toEqual(["skip", "skip"]);
    // B 的路徑停在賣出，買進規則對它是沒走到。
    expect(byId("buy.bull.regular").marks.map((m) => [m.stockId, m.mark])).toEqual([["A", "yes"], ["B", "skip"]]);
    expect(byId("sell").marks).toEqual([]);
    expect(byId("buy").marks).toEqual([]);
    // 動作行與沒有 id 的行不顯示標記。
    expect(rows.filter((row) => row.action).every((row) => row.marks.length === 0)).toBe(true);
  });

  it("每個標記帶著該檔的判斷依據；略過的也留下原因，沒走到或沒寫的為空字串", () => {
    const rows = buildPseudocodeRows(LINES, [trader, stopper]);
    const details = (id: string) => rows.find((row) => row.line.id === id)!.marks.map((m) => m.detail);
    expect(details("sell.stop")).toEqual(["開盤高於停利線", "跌破停利線"]);
    expect(details("sell.trim")).toEqual(["今天沒有轉空頭", ""]);
    expect(details("buy.bull")).toEqual(["", ""]);
    expect(details("buy.bull.regular")).toEqual(["已滿 14 天", ""]);
  });

  it("沒有任何股票走到的規則與其動作行、標題行變暗", () => {
    const rows = buildPseudocodeRows(LINES, [trader, stopper]);
    const reached = Object.fromEntries(rows.map((row) => [`${row.line.id}|${row.line.text}`, row.reached]));
    expect(reached["sell.stop|跌破停利線："]).toBe(true);
    // 整檔賣出：sell.stop 對 B 成立。
    expect(reached["|整檔賣出。"]).toBe(true);
    // sell.trim 全是 skip：規則與動作都沒走到。
    expect(reached["sell.trim|翻空而且超過上限："]).toBe(false);
    expect(reached["|賣到剩上限。"]).toBe(false);
    // 標題行看底下是否有規則被走到。
    expect(reached["sell|二、賣"]).toBe(true);
    expect(reached["buy|三、買"]).toBe(true);
    // buy.bull.regular 對 A 成立（走到），但它的動作行要看是否「成立」：成立 → 走到。
    expect(reached["|買進。"]).toBe(true);
    // buy.bear 全是 skip／沒走到。
    expect(reached["buy.bear|空頭："]).toBe(false);
    // 沒有 id 的頂層文字不淡化。
    expect(reached["|一行沒有 id 的頂層說明"]).toBe(true);
  });

  it("動作行只看上一層規則是否成立：不成立的規則，動作行變暗", () => {
    const rows = buildPseudocodeRows(LINES, [stock("A", [["sell.stop", "no"], ["buy.bull", "yes"], ["buy.bull.regular", "no"]])]);
    const action = (text: string) => rows.find((row) => row.line.text === text)!;
    expect(action("整檔賣出。").reached).toBe(false);
    expect(action("買進。").reached).toBe(false);
    expect(rows.find((row) => row.line.id === "buy.bull.regular")!.reached).toBe(true);
  });

  it("股票篩選只留該檔的標記與依據，也只以該檔判斷是否走到", () => {
    const rowsA = buildPseudocodeRows(LINES, [trader, stopper], "A");
    const stopA = rowsA.find((row) => row.line.id === "sell.stop")!;
    expect(stopA.marks.map((m) => [m.stockId, m.detail])).toEqual([["A", "開盤高於停利線"]]);
    // 篩成 A 後，只有 B 成立的「整檔賣出」不再走到。
    expect(rowsA.find((row) => row.line.text === "整檔賣出。")!.reached).toBe(false);

    const rowsB = buildPseudocodeRows(LINES, [trader, stopper], "B");
    expect(rowsB.find((row) => row.line.id === "buy.bull")!.reached).toBe(false);

    const all = buildPseudocodeRows(LINES, [trader, stopper], ALL_STOCKS);
    expect(all.find((row) => row.line.id === "sell.stop")!.marks).toHaveLength(2);
  });

  it("觸發委託的規則標記帶買賣方向，動作行沿用上一層規則", () => {
    const rows = buildPseudocodeRows(LINES, [trader, stopper]);
    const stop = rows.find((row) => row.line.id === "sell.stop")!;
    expect(stop.marks.map((m) => m.fired)).toEqual([null, "sell"]);
    expect(stop.fired).toBe("sell");
    expect(rows.find((row) => row.line.text === "整檔賣出。")!.fired).toBe("sell");
    expect(rows.find((row) => row.line.id === "buy.bull.regular")!.fired).toBe("buy");
    expect(rows.find((row) => row.line.text === "買進。")!.fired).toBe("buy");
    expect(rows.find((row) => row.line.id === "sell.trim")!.fired).toBeNull();
    expect(rows.find((row) => row.line.text === "賣到剩上限。")!.fired).toBeNull();
  });

  it("成交的委託列在觸發規則底下的動作行，篩掉的股票不列", () => {
    const orders = (filter?: string) =>
      buildPseudocodeRows(LINES, [trader, stopper], filter)
        .filter((row) => row.orders.length > 0)
        .map((row) => [row.line.text, row.orders.map(({ stockId, order }) => `${stockId} ${order.side}`)]);
    expect(orders()).toEqual([
      ["整檔賣出。", ["B sell"]],
      ["買進。", ["A buy"]],
    ]);
    expect(orders("A")).toEqual([["買進。", ["A buy"]]]);
  });

  it("尚無股票資料時所有行都不淡化，也沒有標記與委託", () => {
    const rows = buildPseudocodeRows(LINES, []);
    expect(rows.every((row) => row.reached && row.marks.length === 0 && row.orders.length === 0)).toBe(true);
    expect(rows.every((row) => row.fired === null)).toBe(true);
  });

  it("篩選到不存在的股票時視同沒有資料", () => {
    const rows = buildPseudocodeRows(LINES, [trader], "ZZZ");
    expect(rows.every((row) => row.reached && row.marks.length === 0)).toBe(true);
  });
});

describe("alignState", () => {
  const item = (id: string, value: string): StrategyStateItem => ({ id, label: `標籤${id}`, value, note: "" });

  it("依 id 跨股票對齊，列順序為第一次出現的順序，缺項的欄位為 undefined", () => {
    const a = stock("A", [], { state: [item("regime", "多頭"), item("holding", "100 股")] });
    const b = stock("B", [], { state: [item("holding", "0 股"), item("extra", "只有 B")] });
    const rows = alignState([a, b]);
    expect(rows.map((row) => row.id)).toEqual(["regime", "holding", "extra"]);
    expect(rows[0].cells.map((cell) => cell?.value)).toEqual(["多頭", undefined]);
    expect(rows[1].cells.map((cell) => cell?.value)).toEqual(["100 股", "0 股"]);
    expect(rows[2].cells.map((cell) => cell?.value)).toEqual([undefined, "只有 B"]);
    expect(rows[2].label).toBe("標籤extra");
  });

  it("沒有任何狀態時回傳空陣列", () => {
    expect(alignState([stock("A", []), stock("B", [])])).toEqual([]);
    expect(alignState([])).toEqual([]);
  });
});

describe("stripRegimePrefix", () => {
  it("後端的 headline 已不帶市況前綴，原樣保留", () => {
    expect(stripRegimePrefix("不動作：距上次一般買進 11 天，還沒滿 12 天。")).toBe("不動作：距上次一般買進 11 天，還沒滿 12 天。");
    expect(stripRegimePrefix("空頭試單第 1 階：開盤 21.40。")).toBe("空頭試單第 1 階：開盤 21.40。");
  });

  it("仍容忍舊版回應開頭的「多頭 · 」「空頭 · 」，其他文字不動", () => {
    expect(stripRegimePrefix("多頭 · 不動作：還沒滿 12 天。")).toBe("不動作：還沒滿 12 天。");
    expect(stripRegimePrefix("空頭 · 空頭停利出場：開盤 20.35。")).toBe("空頭停利出場：開盤 20.35。");
    expect(stripRegimePrefix("多頭一般買進：開盤 103.80。")).toBe("多頭一般買進：開盤 103.80。");
    expect(stripRegimePrefix("不動作：多頭 · 空頭")).toBe("不動作：多頭 · 空頭");
    expect(stripRegimePrefix("多頭 · ")).toBe("多頭 · ");
  });
});

describe("splitHeadline", () => {
  it("取第一個全形冒號前的決策標籤，其餘留作說明", () => {
    expect(splitHeadline("不動作：距上次一般買進 11 天。")).toEqual({ lead: "不動作", rest: "：距上次一般買進 11 天。" });
    expect(splitHeadline("空頭試單第 1 階：開盤 21.40。")).toEqual({ lead: "空頭試單第 1 階", rest: "：開盤 21.40。" });
  });

  it("沒有冒號或冒號前太長時不拆", () => {
    expect(splitHeadline("沒有冒號的一句話")).toEqual({ lead: "", rest: "沒有冒號的一句話" });
    expect(splitHeadline("：開頭就是冒號")).toEqual({ lead: "", rest: "：開頭就是冒號" });
    const long = `${"很長的句子".repeat(5)}：後面`;
    expect(splitHeadline(long)).toEqual({ lead: "", rest: long });
  });
});
