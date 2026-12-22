import { describe, expect, it } from "vitest";

import {
  formatAmount,
  formatCompactAmount,
  formatCurrency,
  formatMultiple,
  formatNumber,
  formatPercent,
  formatPercentPlain,
  formatRatioPercent,
  formatShares,
  formatSignedAmount,
  toFiniteNumber,
  trendOf,
} from "./format";

describe("toFiniteNumber", () => {
  it("解析數字與數字字串", () => {
    expect(toFiniteNumber(12.5)).toBe(12.5);
    expect(toFiniteNumber("12.5")).toBe(12.5);
  });

  it("非數字回傳 null", () => {
    expect(toFiniteNumber("Backend Unreachable")).toBeNull();
    expect(toFiniteNumber(Infinity)).toBeNull();
    expect(toFiniteNumber(undefined)).toBeNull();
  });
});

describe("formatCurrency", () => {
  it("含千分位", () => {
    expect(formatCurrency(1234567)).toContain("1,234,567");
  });
  it("套用金額顯示倍率", () => {
    expect(formatCurrency(500_000, 2)).toContain("1,000,000");
  });
  it("負號用數學負號", () => {
    expect(formatCurrency(-1234)).toBe("−$1,234");
  });
  it("非數字回傳破折號", () => {
    expect(formatCurrency("x")).toBe("—");
  });
});

describe("formatNumber", () => {
  it("預設兩位小數", () => {
    expect(formatNumber(12.3)).toBe("12.30");
  });
  it("可指定 0 位小數", () => {
    expect(formatNumber(1000, 0)).toBe("1,000");
  });
  it("非數字回傳破折號", () => {
    expect(formatNumber(null)).toBe("—");
  });
});

describe("formatPercent", () => {
  it("正數加上 + 號", () => {
    expect(formatPercent(12.34)).toBe("+12.34%");
  });
  it("負數保留負號", () => {
    expect(formatPercent(-5)).toBe("−5.00%");
  });
  it("零不加號；四捨五入成零的值也不帶號", () => {
    expect(formatPercent(0)).toBe("0.00%");
    expect(formatPercent(0.001)).toBe("0.00%");
    expect(formatPercent(-0.001)).toBe("0.00%");
  });
});

describe("formatPercentPlain", () => {
  it("已是百分比的佔比，預設一位小數、不加正負號", () => {
    expect(formatPercentPlain(73.4)).toBe("73.4%");
    expect(formatPercentPlain(0)).toBe("0.0%");
  });
  it("可指定小數位數", () => {
    expect(formatPercentPlain(26.55, 2)).toBe("26.55%");
  });
  it("非數字回傳破折號", () => {
    expect(formatPercentPlain(null)).toBe("—");
  });
});

describe("formatAmount 與 formatSignedAmount", () => {
  it("不帶貨幣符號、沒有小數", () => {
    expect(formatAmount(1071866.75)).toBe("1,071,867");
    expect(formatAmount(-216.81)).toBe("−217");
    expect(formatAmount(null)).toBe("—");
  });

  it("正數加號、負數用數學負號，零不帶號", () => {
    expect(formatSignedAmount(971866.75)).toBe("+971,867");
    expect(formatSignedAmount(-4798.7)).toBe("−4,799");
    expect(formatSignedAmount(0)).toBe("0");
    expect(formatSignedAmount(-0.2)).toBe("0");
  });

  it("套用倍率後保留正負方向", () => {
    expect(formatSignedAmount(-500, 1.5)).toBe("−750");
  });
});

describe("formatCompactAmount", () => {
  it("一萬以上用萬，一億以上用億", () => {
    expect(formatCompactAmount(1071866.75)).toBe("107.2 萬");
    expect(formatCompactAmount(100000)).toBe("10 萬");
    expect(formatCompactAmount(12500)).toBe("1.25 萬");
    expect(formatCompactAmount(9500)).toBe("9,500");
    expect(formatCompactAmount(250000000)).toBe("2.5 億");
  });

  it("進位到下一個單位時換單位，負數與倍率都適用", () => {
    expect(formatCompactAmount(99996000)).toBe("1 億");
    expect(formatCompactAmount(-99996000)).toBe("−1 億");
    expect(formatCompactAmount(-60540)).toBe("−6.05 萬");
    expect(formatCompactAmount(100000, 10)).toBe("100 萬");
    expect(formatCompactAmount(undefined)).toBe("—");
  });
});

describe("formatMultiple", () => {
  it("以「倍」為單位、保留兩位小數", () => {
    expect(formatMultiple(10.7187)).toBe("10.72 倍");
    expect(formatMultiple(1)).toBe("1.00 倍");
  });
  it("null（對應後端 JSONFloat 的 NaN/Inf）回傳破折號", () => {
    expect(formatMultiple(null)).toBe("—");
  });
});

describe("formatRatioPercent", () => {
  it("小數比率乘 100 後加上百分號", () => {
    expect(formatRatioPercent(0.047)).toBe("4.70%");
    expect(formatRatioPercent(-0.227)).toBe("−22.70%");
  });
  it("signed 模式為正值加上 + 號", () => {
    expect(formatRatioPercent(0.047, true)).toBe("+4.70%");
    expect(formatRatioPercent(-0.227, true)).toBe("−22.70%");
  });
  it("null 回傳破折號", () => {
    expect(formatRatioPercent(null)).toBe("—");
  });
});

describe("trendOf", () => {
  it("正→profit、負→loss、零與非數字→neutral", () => {
    expect(trendOf(1)).toBe("profit");
    expect(trendOf(-1)).toBe("loss");
    expect(trendOf(0)).toBe("neutral");
    expect(trendOf("nope")).toBe("neutral");
  });
});

describe("formatShares", () => {
  it("保留零股換算的小數，整數股不補零", () => {
    expect(formatShares(1528)).toBe("1,528");
    expect(formatShares(1 / 7)).toBe("0.14285714");
    expect(formatShares(null)).toBe("—");
  });
});
