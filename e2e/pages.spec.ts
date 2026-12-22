/** 策略監控以外的各頁：全部用假資料，不需要後端。策略監控的細節在 strategy-monitor.spec.ts。 */

import { expect, test, type Locator, type Page } from "@playwright/test";

import { mockBackend, respond, type Overrides } from "./mock-backend";
import { FIRST_DAY, LAST_DAY } from "./portfolio-fixture";
import { amount, card, currentPrice, fixToday, horizontalOverflow } from "./strategy-helpers";

/** 每一頁的路徑、決定主要內容的端點、讀不到時的標題，以及讀到之後一定會出現的文字。 */
const PAGES = [
  { path: "/", endpoint: "get_performance_summary", error: "無法載入帳戶資料", content: "總資產" },
  { path: "/unrealized_gains_losses", endpoint: "get_unrealized_gains_losses", error: "無法載入持股", content: "買進批次" },
  { path: "/realized_gains_losses", endpoint: "get_realized_gains_losses", error: "無法載入賣出紀錄", content: "賣出紀錄" },
  { path: "/stock_statistic_data", endpoint: "get_stock_statistic_data", error: "無法載入追蹤標的", content: "00830國泰費城半導體" },
  { path: "/stocks/00830", endpoint: "get_stock_history_data", error: "無法載入歷史股價", content: "關鍵價位" },
  { path: "/performance", endpoint: "get_performance_summary", error: "無法載入績效摘要", content: "逐年報酬" },
] as const;

/** 固定在資料的最後一天，攔截 API 後開啟頁面；回傳收到的 API 請求與頁面上未捕捉的錯誤。 */
async function open(page: Page, path: string, overrides: Overrides = {}) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await fixToday(page, LAST_DAY);
  const requests = await mockBackend(page, overrides);
  await page.goto(path);
  return { requests, errors };
}

/** 走勢圖（以滑桿操作）。 */
const chart = (page: Page, name: string) => page.getByRole("slider", { name: `${name}，左右鍵逐日查看` });

/** 圖上有幾天的資料。 */
const days = async (slider: Locator) => Number(await slider.getAttribute("aria-valuemax")) + 1;

test("總覽：一句話說現況，總資產、配置、決策、對照與最近的買賣都對得上", async ({ page }) => {
  const { errors } = await open(page, "/");
  const main = page.locator("main");

  // 現況與估值依據。
  await expect(page.getByRole("heading", { level: 1, name: "長線股票模擬交易系統" })).toBeAttached();
  await expect(main).toContainText("今天賣出 00830 2,447 股。00631L 多頭、00830 空頭，持有 00631L，現金占 43%。");
  await expect(main).toContainText("以今天的收盤價計算");

  // 帳戶：總資產、今天的變動、錢放在哪裡、累積損益。
  await expect(main).toContainText("1,074,580元");
  await expect(main).toContainText("今天−4,676−0.43%");
  await expect(page.getByRole("img", { name: "資金配置：00631L 57.5%、現金 42.5%" })).toBeVisible();
  await expect(main).toContainText("累積損益+974,580+974.58%");
  const figures = page.getByLabel("資金與損益");
  await expect(figures).toContainText("持股市值617,644占 57.5%");
  await expect(figures).toContainText("未實現損益+20,550");
  await expect(figures).toContainText("已實現損益+954,031");

  // 決策：每檔一句話，只列接下來會改變決定的價位。
  await expect(page.getByRole("heading", { level: 2, name: "今天的決策" })).toBeVisible();
  await expect(card(page, "00830")).toContainText("賣出 2,447 股");
  await expect(currentPrice(page, "00631L", "105.40", "現價")).toBeVisible();
  await expect(card(page, "00830").getByRole("row", { name: /第 2 階試單/ })).toBeVisible();
  await expect(card(page, "00830").getByRole("row", { name: /第 6 階試單/ })).toHaveCount(0);

  // 和買進持有比：較好的一方有標示。
  const compare = page.getByRole("table", { name: "策略與買進持有的績效對照" });
  const drawdown = compare.getByRole("row", { name: /^最大跌幅/ });
  await expect(compare.getByRole("row", { name: /^本金變成/ })).toContainText("10.75 倍9.02 倍");
  await expect(drawdown.getByRole("cell").first()).toHaveAttribute("data-better", "true");
  await expect(drawdown.getByRole("cell").last()).not.toHaveAttribute("data-better", "true");

  // 最近的買賣由新到舊；賣出列出這次的損益。
  const trades = page.locator("#trades li");
  await expect(trades).toHaveCount(6);
  await expect(trades.first()).toContainText("2026-11-20");
  await expect(trades.first()).toContainText("2,447 股 × 20.35");
  await expect(trades.first()).toContainText("−3,194");
  await expect(page.getByRole("link", { name: "全部賣出紀錄" })).toHaveAttribute("href", "/realized_gains_losses");
  expect(errors).toEqual([]);
});

test("總覽的資產走勢：全期用取樣資料，一年內改要逐日資料；鍵盤可以逐日讀值", async ({ page }) => {
  const { requests } = await open(page, "/");
  const slider = chart(page, "策略與買進持有的資產走勢");
  await expect(slider).toHaveAttribute("aria-valuetext", new RegExp(`^${LAST_DAY}，策略 1,074,580，買進持有 `));
  expect(requests).toContain("get_performance_history");

  await page.getByRole("group", { name: "時間範圍" }).getByRole("button", { name: "1年" }).click();
  await expect(slider).toHaveAttribute("aria-valuemax", "261");
  expect(requests).toContain("get_performance_history?from=2025-11-20");

  await slider.focus();
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", /^2025-11-20，/);
  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", /^2025-11-21，/);
  await expect(slider).toContainText("2025-11-21");
  await slider.press("Escape");
  await expect(slider).toHaveAttribute("aria-valuetext", new RegExp(`^${LAST_DAY}，`));
});

test("未實現損益：先說離停利多遠，合計與每一批對得上", async ({ page }) => {
  const { errors } = await open(page, "/unrealized_gains_losses");
  await expect(page.getByText("持有 00631L，帳面上賺 3.4%。再跌 16.4% 到 88.10，就會整檔賣出。")).toBeVisible();
  const totals = page.getByLabel("持股合計");
  await expect(totals).toContainText("合計損益+20,550");
  await expect(totals).toContainText("總投資成本597,094");
  await expect(totals).toContainText("占總資產57.5%");

  const lots = page.getByRole("table", { name: "00631L 持有中的買進批次" }).locator("tbody tr");
  await expect(lots).toHaveCount(4);
  await expect(lots.first()).toContainText("2026-11-09");
  await expect(lots.first()).toContainText("11 天");
  await expect(lots.first()).toContainText("+1,981");
  await expect(lots.last()).toContainText("2026-09-28");
  await page.getByRole("link", { name: "00631L元大台灣50正2" }).click();
  await expect(page).toHaveURL(/\/stocks\/00631L$/);
  expect(errors).toEqual([]);
});

test("已實現損益：篩選股票、切換單位，點柱子展開那一次的批次", async ({ page }) => {
  const { errors } = await open(page, "/realized_gains_losses");
  await expect(page.getByText(/^賣出 7 次，4 次賺錢；賺的平均賺 /)).toBeVisible();
  const stats = page.getByLabel("出場成績");
  const rows = page.locator("#exits tbody > tr[id]");
  await expect(stats).toContainText("合計損益+954,031");
  await expect(stats).toContainText("賺錢的次數4 次占 7 次的 57%");
  await expect(rows).toHaveCount(7);

  // 最右邊的柱子是最近一次賣出：點了會展開下方那一列。
  const columns = page.getByRole("img", { name: /^每次賣出的損益，共 7 次/ });
  const box = (await columns.boundingBox())!;
  await columns.click({ position: { x: box.width - 12, y: box.height / 2 } });
  const lots = page.getByRole("table", { name: "2026-11-20 賣出 00830 的買進批次" });
  await expect(lots).toBeInViewport();
  await expect(lots.locator("tbody tr")).toHaveCount(2);
  const toggle = page.getByRole("button", { name: "2 批：2026-11-20 賣出 00830 的買進批次" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(lots).toHaveCount(0);

  // 篩成一檔：統計、柱狀圖與表格一起變。
  await page.getByRole("group", { name: "股票篩選" }).getByRole("button", { name: "00830" }).click();
  await expect(rows).toHaveCount(4);
  await expect(stats).toContainText("賺錢的次數1 次占 4 次的 25%");
  await expect(page.getByRole("img", { name: /^每次賣出的損益，共 4 次，1 次賺錢/ })).toBeVisible();

  const unit = page.getByRole("group", { name: "柱狀圖單位" });
  await expect(page.locator("#chart svg text").first()).not.toContainText("%");
  await unit.getByRole("button", { name: "報酬率" }).click();
  await expect(page.locator("#chart svg text").first()).toContainText("%");
  expect(errors).toEqual([]);
});

test("追蹤標的到個股：現在的位置、走勢圖、關鍵價位與買賣紀錄", async ({ page }) => {
  const { errors } = await open(page, "/stock_statistic_data");
  await expect(page.getByText("和近一年最高的收盤價比，00631L 低 2.1%，00830 低 17.3%。")).toBeVisible();
  const row = page.getByRole("group", { name: "00830 國泰費城半導體" });
  await expect(row).toContainText("20.35−2.15（−9.56%）");
  await expect(row).toContainText("沒有持股");
  await expect(row.getByRole("img", { name: /^近一年收盤價介於 .* 與 24\.60/ })).toBeVisible();
  await row.getByRole("link", { name: "看走勢與買賣點" }).click();

  // 個股頁：標題、摘要，走勢預設近一年。
  await expect(page).toHaveURL(/\/stocks\/00830$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("00830國泰費城半導體空頭");
  await expect(page).toHaveTitle(/^00830 走勢與買賣點/);
  await expect(page.getByText("今天收盤 20.35，跌 9.56%；比近一年最高 24.60 低 17.3%。")).toBeVisible();
  await expect(page.getByLabel("00830 摘要")).toContainText("目前持有沒有");
  await expect(page.getByLabel("00830 摘要")).toContainText("賣出 4 次，1 次賺錢");
  const slider = chart(page, "00830 收盤價走勢");
  expect(await days(slider)).toBe(262);
  await expect(page.getByRole("table", { name: "00830 關鍵價位" }).getByRole("row", { name: "20.35 收盤", exact: true })).toBeVisible();

  // 有買賣的那天，提示框列出成交內容。
  await slider.focus();
  await slider.press("End");
  await expect(slider).toContainText("2,447 股 × 20.35");

  // 範圍同時決定圖與買賣紀錄。
  const trades = page.getByRole("table", { name: "買賣紀錄，由新到舊" }).locator("tbody tr");
  const inYear = await trades.count();
  await page.getByRole("group", { name: "時間範圍" }).getByRole("button", { name: "全部" }).click();
  await expect(slider).toHaveAttribute("aria-valuemax", /^1\d{3}$/);
  expect(await trades.count()).toBeGreaterThan(inYear);

  // 直接換到另一檔。
  await page.getByRole("navigation", { name: "切換股票" }).getByRole("link", { name: "00631L" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("00631L");
  await expect(page.getByLabel("00631L 摘要")).toContainText("目前持有5,860 股");
  expect(errors).toEqual([]);
});

test("沒有追蹤的股票：說明查無資料並連回追蹤標的", async ({ page }) => {
  await open(page, "/stocks/9999");
  await expect(page.getByText("查無此股票的歷史資料")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "追蹤標的" })).toHaveAttribute("href", "/stock_statistic_data");
});

test("網址不存在、資料格式不對：都有說明，頁首的分頁照常可用", async ({ page }) => {
  await open(page, "/no-such-page", { get_unrealized_gains_losses: () => ({ json: { unexpected: true } }) });
  await expect(page.getByRole("heading", { level: 1, name: "找不到這一頁" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "主導覽" });
  await nav.getByRole("link", { name: "未實現損益" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "這一頁出了問題" })).toBeVisible();
  await expect(page.getByRole("button", { name: "重試" })).toBeVisible();
  await nav.getByRole("link", { name: "已實現損益" }).click();
  await expect(page.getByLabel("出場成績")).toBeVisible();
});

test("策略績效：對照、逐年報酬與走勢；自選指標會記住", async ({ page }) => {
  const { requests, errors } = await open(page, "/performance");
  await expect(page.getByText(/^7\.6 年，本金變成 10\.75 倍；同期買進持有是 9\.02 倍。/)).toBeVisible();
  await expect(page.getByText(`回測期間 ${FIRST_DAY} 到 ${LAST_DAY}`)).toBeVisible();
  const years = page.getByRole("table", { name: "策略與買進持有的逐年報酬率" });
  await expect(years.locator("tbody tr")).toHaveCount(8);
  await expect(page.getByText("＊ 不滿一年：2019 年從 04/15 開始，2026 年到 11/20 為止。")).toBeVisible();

  // 預設三張圖共用時間範圍與游標。
  const charts = page.locator('section[id^="trend-"]');
  await expect(charts).toHaveCount(3);
  const assets = page.locator("#trend-assets").getByRole("slider");
  const drawdown = page.locator("#trend-drawdown").getByRole("slider");
  await assets.focus();
  await assets.press("Home");
  await expect(drawdown).toHaveAttribute("aria-valuenow", "0");

  // 對數座標只影響金額與倍數的圖；三個月內要逐日資料。
  await page.getByRole("group", { name: "座標" }).getByRole("button", { name: "對數" }).click();
  await expect(page.locator("#trend-assets")).toContainText("對數座標");
  await expect(page.locator("#trend-drawdown")).not.toContainText("對數座標");
  await page.getByRole("group", { name: "時間範圍" }).getByRole("button", { name: "3個月" }).click();
  await expect(assets).toHaveAttribute("aria-valuetext", new RegExp(`^${LAST_DAY}，`));
  expect(requests).toContain("get_performance_history?from=2025-11-20");

  // 全部取消後再選一個：重新整理後仍是同一個選擇。
  await page.getByRole("button", { name: /^選指標（\d+）$/ }).click();
  const picker = page.getByRole("group", { name: "要顯示的指標" });
  await picker.getByRole("button", { name: "全部取消" }).click();
  await expect(page.getByText("還沒有選指標")).toBeVisible();
  await picker.getByRole("group", { name: "本金倍數" }).getByRole("checkbox").first().check();
  await expect(charts).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "選指標（1）" })).toBeVisible();
  await expect(page.locator("#trend-multiple")).toBeVisible();

  // 表格版：每月一列，由新到舊。
  await page.getByText("用表格看各月的數字").click();
  const table = page.getByRole("region", { name: "各月最後一筆的績效數值" });
  await expect(table.locator("tbody tr")).toHaveCount(92);
  await expect(table.locator("tbody tr").first()).toContainText(LAST_DAY);
  expect(errors).toEqual([]);
});

test("金額倍率：用自己的總資金換算，換頁與重新整理後都沿用，股價與百分比不變", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: /^金額 1×$/ }).click();
  const settings = page.getByRole("dialog", { name: "金額縮放倍率" });
  await settings.getByLabel("你目前可運用的總資金").fill("2,149,160.5");
  await settings.getByRole("button", { name: "計算並套用" }).click();
  await expect(settings.getByRole("status")).toContainText("套用 2×");
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);

  await expect(page.locator("main")).toContainText(`${amount(1_074_580.25, 2)}元`);
  await expect(currentPrice(page, "00631L", "105.40", "現價")).toBeVisible();
  await page.getByRole("navigation", { name: "主導覽" }).getByRole("link", { name: "未實現損益" }).click();
  await expect(page.getByLabel("持股合計")).toContainText(`現值${amount(617_644, 2)}`);
  await expect(page.getByLabel("持股合計")).toContainText("報酬率+3.44%");
  await page.reload();
  await expect(page.getByLabel("持股合計")).toContainText(`現值${amount(617_644, 2)}`);
});

test("深色與淺色：跟隨系統，手動切換後記住", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "切換為淺色" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "切換為深色" })).toBeVisible();
});

test("手機（375px）：每一頁都沒有水平溢位，底部分頁標出所在位置", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { errors } = await open(page, "/");
  const nav = page.getByRole("navigation", { name: "主導覽" });
  for (const { path, content } of PAGES) {
    await page.goto(path);
    await expect(page.locator("main").getByText(content).first()).toBeVisible();
    expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(1);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(nav.locator('[aria-current="page"]')).toBeInViewport();
  }
  expect(errors).toEqual([]);
});

test.describe("觸控", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("點一下柱子就展開那一次賣出，不需要先有游標移動", async ({ page }) => {
    await open(page, "/realized_gains_losses");
    const columns = page.getByRole("img", { name: /^每次賣出的損益，共 7 次/ });
    const box = (await columns.boundingBox())!;
    await columns.tap({ position: { x: box.width - 12, y: box.height / 2 } });
    await expect(page.getByRole("table", { name: "2026-11-20 賣出 00830 的買進批次" })).toBeInViewport();
  });
});

for (const { path, endpoint, error, content } of PAGES) {
  test(`讀取失敗 ${path}：說明讀不到什麼，重新載入後恢復`, async ({ page }) => {
    let failing = true;
    const { errors } = await open(page, path, {
      [endpoint]: (url) => (failing ? { status: 503, json: { error: "temporary" } } : respond(url)),
    });
    const main = page.locator("main");
    await expect(main.getByText(error)).toBeVisible();
    failing = false;
    await main.getByRole("button", { name: "重新載入" }).first().click();
    await expect(main.getByText(content).first()).toBeVisible();
    await expect(main.getByText(error)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
