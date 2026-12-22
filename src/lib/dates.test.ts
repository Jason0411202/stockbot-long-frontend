import { describe, expect, it } from "vitest";

import { dateMs, dayLabel, daysBetween, shiftMonths, shortDate, taipeiToday } from "./dates";

describe("daysBetween", () => {
  it("算日曆天數，跨年與閏日都正確", () => {
    expect(daysBetween("2026-12-14", "2026-12-22")).toBe(8);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
    expect(daysBetween("2026-12-22", "2026-12-22")).toBe(0);
  });

  it("格式不符時為 null，不會變成 NaN 天", () => {
    expect(daysBetween("", "2026-12-22")).toBeNull();
    expect(Number.isNaN(dateMs("2026/12/22"))).toBe(true);
  });
});

describe("shiftMonths", () => {
  it("往前一年與跨年", () => {
    expect(shiftMonths("2026-12-22", -12)).toBe("2025-12-22");
    expect(shiftMonths("2026-01-15", -3)).toBe("2025-10-15");
  });

  it("目標月份沒有那一天時取月底", () => {
    expect(shiftMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftMonths("2024-02-29", -12)).toBe("2023-02-28");
  });
});

describe("日期稱呼", () => {
  it("今天用「今天」，同一年用 MM/DD，不同年補年份", () => {
    expect(dayLabel("2026-12-22", "2026-12-22")).toBe("今天");
    expect(dayLabel("2026-12-21", "2026-12-22")).toBe("12/21");
    expect(dayLabel("2025-12-31", "2026-01-02")).toBe("2025/12/31");
  });

  it("台北時間的今天：UTC 傍晚已經是台北的隔天", () => {
    expect(taipeiToday(new Date("2026-12-21T15:59:00Z"))).toBe("2026-12-21");
    expect(taipeiToday(new Date("2026-12-21T16:00:00Z"))).toBe("2026-12-22");
  });

  it("shortDate 縮成 MM/DD，格式不符原樣回傳", () => {
    expect(shortDate("2026-11-09")).toBe("11/09");
    expect(shortDate("未知")).toBe("未知");
  });
});
