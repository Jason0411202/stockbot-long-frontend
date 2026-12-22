import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseTheme, THEME_COLOR, themeToStore } from "./theme";

const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** 取出某個選擇器第一次出現的區塊裡宣告的顏色變數。 */
function colors(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return new Map([...block.matchAll(/(--(?:color|chart|shadow)-[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2]]));
}

describe("主題", () => {
  it("只接受 light 與 dark，其餘視為跟隨系統", () => {
    expect(["light", "dark", "", "auto", null].map(parseTheme)).toEqual(["light", "dark", null, null, null]);
  });

  it("切回和系統相同時恢復跟隨", () => {
    expect(themeToStore("dark", "light")).toBe("dark");
    expect(themeToStore("light", "light")).toBe("");
  });

  it("深色主題替每個顏色變數都挑了自己的值，沒有漏掉的", () => {
    const light = colors(":root");
    const dark = colors(':root[data-theme="dark"]');
    expect(light.size).toBeGreaterThan(25);
    expect([...dark.keys()].sort()).toEqual([...light.keys()].sort());
  });

  it("瀏覽器工具列顏色和頁首底色一致", () => {
    expect(colors(":root").get("--color-band")).toBe(THEME_COLOR.light);
    expect(colors(':root[data-theme="dark"]').get("--color-band")).toBe(THEME_COLOR.dark);
  });
});
