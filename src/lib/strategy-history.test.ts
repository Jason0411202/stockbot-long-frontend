import { describe, expect, it } from "vitest";

import type { StrategyHistoryEntry, StrategyMonitorHistory } from "@/lib/api/strategy-types";

import {
  formatRecordedAt,
  isIdleSummary,
  isReplaying,
  knownLatestDate,
  neighbourDates,
  shortDate,
  statusPill,
  summarySegments,
  toSelection,
} from "./strategy-history";

function entry(date: string, summary = "00631L 不動作；00830 不動作"): StrategyHistoryEntry {
  return { decision_date: date, execution_mode: "live", recorded_at: `${date}T01:10:00Z`, summary };
}

function history(overrides: Partial<StrategyMonitorHistory> = {}): StrategyMonitorHistory {
  return {
    entries: [entry("2026-11-20"), entry("2026-11-19"), entry("2026-11-17")],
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
    expect(knownLatestDate(history())).toBe("2026-11-20");
    expect(knownLatestDate(history(), "2026-11-21")).toBe("2026-11-21");
    expect(knownLatestDate(history(), "2026-11-10")).toBe("2026-11-20");
    expect(knownLatestDate(undefined, "2026-11-10")).toBe("2026-11-10");
    expect(knownLatestDate(undefined)).toBe("");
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

describe("summarySegments / isIdleSummary", () => {
  it("以全形分號拆出各檔片段並判斷買進（含試單）、賣出、不動作", () => {
    expect(summarySegments("00631L 多頭買進 1,238 股；00830 不動作")).toEqual([
      { text: "00631L 多頭買進 1,238 股", kind: "buy" },
      { text: "00830 不動作", kind: "idle" },
    ]);
    expect(summarySegments("00830 空頭停利賣出 2,447 股；00631L 不動作").map((s) => s.kind)).toEqual(["sell", "idle"]);
    expect(summarySegments("00830 空頭試單 1,197 股")[0].kind).toBe("buy");
    expect(summarySegments("00830 翻空減碼")[0].kind).toBe("other");
    expect(summarySegments("")).toEqual([]);
  });

  it("只有每一檔都不動作才算不動作日", () => {
    expect(isIdleSummary("00631L 不動作；00830 不動作")).toBe(true);
    expect(isIdleSummary("00631L 多頭買進 1,234 股；00830 不動作")).toBe(false);
    expect(isIdleSummary("00831 不動作;00830 不動作")).toBe(true);
    expect(isIdleSummary("00830 空頭停利賣出 100 股")).toBe(false);
    expect(isIdleSummary("")).toBe(false);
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

describe("shortDate", () => {
  it("把 YYYY-MM-DD 縮成 MM/DD，格式不符時原樣回傳", () => {
    expect(shortDate("2026-10-14")).toBe("10/14");
    expect(shortDate("2026-1-4")).toBe("2026-1-4");
    expect(shortDate("")).toBe("");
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
