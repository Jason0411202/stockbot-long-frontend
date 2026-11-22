import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** 讀取 feedback.module.css 原文，取出選擇器含 data-tone="error" 的規則內容。 */
function errorRules(): string[] {
  const css = readFileSync(join(process.cwd(), "src/components/ui/feedback.module.css"), "utf8");
  return [...css.matchAll(/([^{}]*data-tone="error"[^{}]*)\{([^}]*)\}/g)].map((match) => match[2]);
}

describe("MessageState 錯誤樣式", () => {
  it("錯誤用警示色，不使用台股漲跌的紅綠（避免錯誤被讀成損益）", () => {
    const rules = errorRules();
    expect(rules.length).toBeGreaterThanOrEqual(2);
    for (const body of rules) {
      expect(body).not.toMatch(/--color-(loss|profit)/);
      expect(body).toMatch(/--color-warn/);
    }
  });
});
