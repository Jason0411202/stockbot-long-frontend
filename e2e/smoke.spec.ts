/**
 * 煙霧測試：不攔截 API，直接用真實後端的資料開每一頁，確認內容有載入、沒有未捕捉的錯誤。
 * 只檢查和當天持股、行情無關的部分；也可以對正式環境執行：
 *   PLAYWRIGHT_BASE_URL=https://stockbot-long-frontend.vercel.app npx playwright test smoke
 */

import { expect, test, type Page } from "@playwright/test";

import { horizontalOverflow } from "./strategy-helpers";

/** 開啟頁面並收集未捕捉的錯誤。 */
async function open(page: Page, path: string): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(path);
  return errors;
}

/** 真實後端的回應時間不固定，內容多等一會兒。 */
const LOADED = { timeout: 20_000 };

const PAGES = [
  { path: "/", heading: "長線股票模擬交易系統", content: "總資產" },
  { path: "/strategy_monitor", heading: "策略監控", content: "交易策略（虛擬碼）" },
  { path: "/unrealized_gains_losses", heading: "未實現損益", content: /總投資成本|目前沒有持股/ },
  { path: "/realized_gains_losses", heading: "已實現損益", content: /賺錢的次數|還沒有賣出過/ },
  { path: "/stock_statistic_data", heading: "追蹤標的", content: "上次比現在便宜" },
  { path: "/performance", heading: "策略績效", content: "和買進持有比" },
];

for (const { path, heading, content } of PAGES) {
  test(`${heading}（${path}）：載入真實資料，沒有錯誤`, async ({ page }, testInfo) => {
    const errors = await open(page, path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeAttached();
    await expect(page.locator("main").getByText(content).first()).toBeVisible(LOADED);
    await expect(page.locator("main")).not.toContainText(/無法載入|暫時讀不到|undefined|NaN/, LOADED);
    await testInfo.attach("page", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    expect(errors).toEqual([]);
  });
}

test("個股：走勢圖可以切換時間範圍，鍵盤可以逐日讀值", async ({ page }) => {
  const errors = await open(page, "/stocks/00631L");
  const chart = page.getByRole("slider", { name: /^00631L 收盤價走勢/ });
  await expect(chart).toBeVisible(LOADED);
  const year = Number(await chart.getAttribute("aria-valuemax"));
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await expect.poll(async () => Number(await chart.getAttribute("aria-valuemax"))).toBeGreaterThan(year);
  await chart.focus();
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuenow", "0");
  expect(errors).toEqual([]);
});

test("手機寬度：首頁沒有水平溢位", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/");
  await expect(page.getByText("總資產").first()).toBeVisible(LOADED);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
});
