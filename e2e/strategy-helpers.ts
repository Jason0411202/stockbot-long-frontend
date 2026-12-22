/** e2e 共用的頁面輔助：固定日期、金額格式、全頁截圖，以及策略監控各部分的定位。 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page, TestInfo } from "@playwright/test";

/**
 * 把瀏覽器的「今天」固定在某一天下午（只固定日期，計時器照常），
 * 畫面上的「今天」「昨天」才不會隨執行測試的日期改變。
 */
export async function fixToday(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(`${date}T14:00:00+08:00`));
}

/** 不帶貨幣符號的金額（無小數），用在帳戶總覽與表格；倍率預設 1。 */
export function amount(value: number, scale = 1): string {
  return new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 }).format(value * scale);
}

/** 帶貨幣符號的金額（無小數），用在成交委託；倍率預設 1。 */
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
  return page.locator(`#pseudocode tr[data-rule="${id}"]`);
}

/** 某條規則上某一檔的那一格：成不成立與依據。 */
export function verdict(page: Page, id: string, stockId: string) {
  return rule(page, id).locator(`td[data-stock="${stockId}"]`);
}

/** 關鍵價位中目前價格的那一列（例：105.40 開盤）。 */
export function currentPrice(page: Page, stockId: string, price: string, label = "開盤") {
  return card(page, stockId).getByRole("row", { name: `${price} ${label}`, exact: true });
}

/** 「最近的決策」中某一天的那一列。 */
export function recentDay(page: Page, date: string) {
  return page.locator("#recent li button").filter({ has: page.locator(`time[datetime="${date}"]`) });
}

/** 頁首的決策日期下拉。 */
export function dateSelect(page: Page) {
  return page.getByLabel("決策日期", { exact: true });
}

/** 頁面水平方向超出視窗的像素數（手機版不可溢位）。 */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
