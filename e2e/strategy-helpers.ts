/**
 * 策略監控 e2e 共用的頁面輔助：金額格式、全頁截圖、決策卡與虛擬碼規則的定位。
 * strategy-monitor.spec.ts（假資料）與 backend-contract.spec.ts（後端真實輸出）共用。
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page, TestInfo } from "@playwright/test";

/** 與頁面相同格式的新台幣金額（無小數），倍率預設 1。 */
export function twd(value: number, scale = 1): string {
  return new Intl.NumberFormat("zh-TW", { style: "currency", currency: "TWD", maximumFractionDigits: 0 }).format(
    value * scale,
  );
}

/**
 * 全頁截圖：先「立即」捲回頂端（網站預設平滑捲動，不然 sticky 標頭會停在半路）並隱藏 Next 開發模式的浮動圖示；
 * 附在測試報告，並在設定 STRATEGY_SHOTS_DIR 時另存一份 PNG。
 */
export async function shot(page: Page, testInfo: TestInfo, name: string) {
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  const body = await page.screenshot({ fullPage: true });
  await testInfo.attach(name, { body, contentType: "image/png" });
  const dir = process.env.STRATEGY_SHOTS_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), body);
  }
}

/** 某檔股票的決策卡。 */
export function card(page: Page, stockId: string) {
  return page.getByRole("article", { name: `${stockId} 決策`, exact: true });
}

/** 虛擬碼中某條規則的那一行（依 data-rule）。 */
export function rule(page: Page, id: string) {
  return page.locator(`#pseudocode li[data-rule="${id}"]`);
}

/** 頁首的決策日期下拉。 */
export function dateSelect(page: Page) {
  return page.getByLabel("決策日期", { exact: true });
}

/** 頁面水平方向超出視窗的像素數（手機版不可溢位）。 */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
