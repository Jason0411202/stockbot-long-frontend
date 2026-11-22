import { describe, expect, it } from "vitest";

import type {
  StrategyHistoryAction,
  StrategyHistoryEntry,
  StrategyMonitorHistory,
} from "@/lib/api/strategy-types";

import {
  formatRecordedAt,
  groupByMonth,
  historySignature,
  historyTotal,
  isReplaying,
  knownLatestDate,
  neighbourDates,
  shortDate,
  statusPill,
  summaryParts,
  toSelection,
} from "./strategy-history";

function entry(date: string, overrides: Partial<StrategyHistoryEntry> = {}): StrategyHistoryEntry {
  return {
    decision_date: date,
    execution_mode: "live",
    recorded_at: `${date}T01:10:00Z`,
    summary: "00631L 不動作；00830 不動作",
    idle: true,
    actions: [],
    ...overrides,
  };
}

function history(overrides: Partial<StrategyMonitorHistory> = {}): StrategyMonitorHistory {
  return {
    entries: [entry("2026-11-20"), entry("2026-11-19"), entry("2026-11-17")],
    total: 3,
    oldest_date: "2026-11-17",
    newest_date: "2026-11-20",
    last_processed_date: "2026-11-20",
    latest_market_date: "2026-11-20",
    ...overrides,
  };
}

describe("neighbourDates", () => {
  const entries = [entry("2026-11-20"), entry("2026-11-19"), entry("2026-11-17")];

  it("找出清單內某天的前一天與後一天（清單由新到舊）", () => {
    expect(neighbourDates(entries, "2026-11-19")).toEqual({ older: "2026-11-17", newer: "2026-11-20" });
  });

  it("首尾沒有相鄰日期時為 null", () => {
    expect(neighbourDates(entries, "2026-11-20")).toEqual({ older: "2026-11-19", newer: null });
    expect(neighbourDates(entries, "2026-11-17")).toEqual({ older: null, newer: "2026-11-19" });
  });

  it("目前日期不在清單內（例如快照比清單更新）也能跳到最近的相鄰日", () => {
    expect(neighbourDates(entries, "2026-11-21")).toEqual({ older: "2026-11-20", newer: null });
    expect(neighbourDates(entries, "2026-11-18")).toEqual({ older: "2026-11-17", newer: "2026-11-19" });
  });

  it("不依賴清單排序，空清單沒有相鄰日期", () => {
    expect(neighbourDates([...entries].reverse(), "2026-11-19")).toEqual({ older: "2026-11-17", newer: "2026-11-20" });
    expect(neighbourDates([], "2026-11-19")).toEqual({ older: null, newer: null });
  });
});

describe("knownLatestDate / toSelection", () => {
  it("已知最新日取清單最新日與跟隨中快照日較晚者", () => {
    expect(knownLatestDate("2026-11-20")).toBe("2026-11-20");
    expect(knownLatestDate("2026-11-20", "2026-11-21")).toBe("2026-11-21");
    expect(knownLatestDate("2026-11-20", "2026-11-10")).toBe("2026-11-20");
    expect(knownLatestDate("", "2026-11-10")).toBe("2026-11-10");
    expect(knownLatestDate("")).toBe("");
  });

  it("選到已知最新日（或更晚）時回到跟隨最新，其餘維持選定日期", () => {
    expect(toSelection("2026-11-20", "2026-11-20")).toBe("");
    expect(toSelection("2026-11-19", "2026-11-20")).toBe("2026-11-19");
    expect(toSelection("2026-11-20", "2026-11-21")).toBe("2026-11-20");
  });

  it("空字串（回到最新）維持空字串；還不知道最新日時不會把日期當成最新", () => {
    expect(toSelection("", "2026-11-20")).toBe("");
    expect(toSelection("2026-11-19", "")).toBe("2026-11-19");
  });
});

describe("groupByMonth", () => {
  it("依相鄰的年月分組並保留原順序", () => {
    const groups = groupByMonth([
      entry("2026-11-20"),
      entry("2026-11-02"),
      entry("2026-10-30"),
      entry("2026-10-01"),
      entry("2025-12-31"),
    ]);
    expect(groups.map((group) => group.month)).toEqual(["2026-11", "2026-10", "2025-12"]);
    expect(groups.map((group) => group.entries.map((e) => e.decision_date))).toEqual([
      ["2026-11-20", "2026-11-02"],
      ["2026-10-30", "2026-10-01"],
      ["2025-12-31"],
    ]);
  });

  it("空清單沒有群組；上千筆也能一次分完", () => {
    expect(groupByMonth([])).toEqual([]);
    const many = Array.from({ length: 1800 }, (_, i) => {
      const day = new Date(Date.UTC(2026, 10, 20) - i * 86_400_000);
      return entry(day.toISOString().slice(0, 10));
    });
    const groups = groupByMonth(many);
    expect(groups.reduce((sum, group) => sum + group.entries.length, 0)).toBe(1800);
    expect(groups[0].month).toBe("2026-11");
  });
});

describe("summaryParts", () => {
  const actions: StrategyHistoryAction[] = [
    { stock_id: "00631L", side: "buy", rule: "buy.bull.regular" },
    { stock_id: "00830", side: "sell", rule: "sell.stop" },
  ];

  it("依分號切出各檔片段，片段提到有成交的股票就依 actions 的買賣方向上色", () => {
    expect(summaryParts("00631L 多頭買進 1,238 股；00830 空頭停利賣出 2,447 股", actions)).toEqual([
      { text: "00631L 多頭買進 1,238 股", kind: "buy" },
      { text: "00830 空頭停利賣出 2,447 股", kind: "sell" },
    ]);
  });

  it("沒有成交的股票片段不上色，不解讀片段裡的文字", () => {
    expect(summaryParts("00631L 不動作；00830 空頭試單 1,197 股", [{ stock_id: "00830", side: "buy", rule: "buy.bear.probe" }])).toEqual([
      { text: "00631L 不動作", kind: "none" },
      { text: "00830 空頭試單 1,197 股", kind: "buy" },
    ]);
    // 文字裡就算出現「買進」，沒有對應 actions 也不上色。
    expect(summaryParts("00631L 買進買進", [])).toEqual([{ text: "00631L 買進買進", kind: "none" }]);
  });

  it("沒有 actions（或後端沒回）時全部不上色；空摘要沒有片段；也接受半形分號", () => {
    expect(summaryParts("00631L 不動作;00830 不動作").map((part) => part.kind)).toEqual(["none", "none"]);
    expect(summaryParts("", actions)).toEqual([]);
  });
});

describe("historyTotal / historySignature", () => {
  it("total 優先採用後端回報的筆數（帶 limit 時 entries 只是一部分），缺少時退回已載入筆數", () => {
    expect(historyTotal(history({ total: 1812, entries: [entry("2026-11-20")] }))).toBe(1812);
    expect(historyTotal({ ...history(), total: undefined as unknown as number })).toBe(3);
    expect(historyTotal(undefined)).toBe(0);
  });

  it("簽名由決策日數量與最新日組成；任一改變簽名就不同，尚未載入時為空字串", () => {
    expect(historySignature(history())).toBe("3:2026-11-20");
    expect(historySignature(history({ total: 4 }))).not.toBe(historySignature(history()));
    expect(historySignature(history({ newest_date: "2026-11-23" }))).not.toBe(historySignature(history()));
    // 輪詢帶 limit 只影響 entries，不影響簽名。
    expect(historySignature(history({ entries: [entry("2026-11-20")] }))).toBe(historySignature(history()));
    expect(historySignature(undefined)).toBe("");
  });
});

describe("shortDate", () => {
  it("把 YYYY-MM-DD 縮成 MM/DD，格式不符時原樣回傳", () => {
    expect(shortDate("2026-10-14")).toBe("10/14");
    expect(shortDate("2026-1-4")).toBe("2026-1-4");
    expect(shortDate("")).toBe("");
  });
});

describe("isReplaying / statusPill", () => {
  it("已處理到的日期早於行情最新日就是回放中", () => {
    expect(isReplaying(history({ last_processed_date: "2026-10-30", latest_market_date: "2026-11-20" }))).toBe(true);
    expect(isReplaying(history())).toBe(false);
    // 開盤後已處理當天、當天收盤行情還沒到：已處理日比行情日新，不算回放。
    expect(isReplaying(history({ last_processed_date: "2026-11-20", latest_market_date: "2026-11-19" }))).toBe(false);
    expect(isReplaying(history({ last_processed_date: "", latest_market_date: "2026-11-20" }))).toBe(true);
    expect(isReplaying(history({ latest_market_date: "" }))).toBe(false);
    expect(isReplaying(undefined)).toBe(false);
  });

  it("一般狀態顯示「已處理到 X」", () => {
    expect(statusPill(history())).toEqual({ tone: "ok", text: "已處理到 2026-11-20" });
  });

  it("回放中顯示「回放中：已處理到 X（行情到 Y）」", () => {
    expect(statusPill(history({ last_processed_date: "2026-10-30" }))).toEqual({
      tone: "replay",
      text: "回放中：已處理到 2026-10-30（行情到 2026-11-20）",
    });
    expect(statusPill(history({ last_processed_date: "" }))).toEqual({
      tone: "replay",
      text: "回放中：尚未處理（行情到 2026-11-20）",
    });
  });

  it("尚未載入清單時沒有標籤；沒有任何日期資料時顯示尚未處理", () => {
    expect(statusPill(undefined)).toBeNull();
    expect(statusPill(history({ last_processed_date: "", latest_market_date: "" }))).toEqual({
      tone: "empty",
      text: "尚未處理任何交易日",
    });
  });
});

describe("formatRecordedAt", () => {
  it("轉成台北時間的 MM/DD HH:mm", () => {
    expect(formatRecordedAt("2026-11-20T01:10:04Z")).toBe("11/20 09:10");
    expect(formatRecordedAt("2026-11-20T16:05:00Z")).toBe("11/21 00:05");
    expect(formatRecordedAt("2026-11-20T09:10:04+08:00")).toBe("11/20 09:10");
  });

  it("無法解析時回傳破折號", () => {
    expect(formatRecordedAt("")).toBe("—");
    expect(formatRecordedAt("not a date")).toBe("—");
  });
});
