import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page, type TestInfo } from "@playwright/test";

import type { StrategyHistoryEntry, StrategyMonitor, StrategyMonitorHistory } from "../src/lib/api/strategy-types";
import {
  BUY_DATE,
  LATEST_DATE,
  PROBE_DATE,
  hasStrategyMonitor,
  historyNotFoundBody,
  makeEmptyReplayHistory,
  makeLongStrategyMonitorHistory,
  makeReplayHistory,
  makeStrategyDefinition,
  makeStrategyMonitor,
  makeStrategyMonitorHistory,
  makeUnavailableStockMonitor,
  monitorUnavailableBody,
  performanceSummaryFixture,
} from "./strategy-fixture";

const definitionEndpoint = "**/api/get_strategy_definition";
const historyEndpoint = /\/api\/get_strategy_monitor_history(?:\?[^#]*)?$/;
const monitorEndpoint = /\/api\/get_strategy_monitor(?:\?[^#]*)?$/;
const summaryEndpoint = "**/api/get_performance_summary";

/** 一次 mock 回應：預設 200。 */
interface Reply {
  status?: number;
  json: unknown;
}

/** 覆寫預設 mock：每支端點可用函式依請求回傳自訂回應（決策日清單會收到 limit 參數，沒帶為 null）。 */
interface MockOptions {
  definition?: () => Reply;
  history?: (limit: number | null) => Reply;
  monitor?: (date: string | null) => Reply | Promise<Reply>;
}

/** mock 收到的請求參數：決策快照的 date、決策日清單的 limit（沒帶為 null）。 */
interface MockRequests {
  monitor: Array<string | null>;
  history: Array<number | null>;
}

/** 註冊三支策略監控端點（與全域金額設定會讀的績效摘要）；回傳各端點收到的查詢參數紀錄。 */
async function mockApi(page: Page, options: MockOptions = {}): Promise<MockRequests> {
  const requests: MockRequests = { monitor: [], history: [] };
  await page.route(definitionEndpoint, (route) =>
    route.fulfill(options.definition?.() ?? { json: makeStrategyDefinition() }),
  );
  await page.route(historyEndpoint, (route) => {
    const raw = new URL(route.request().url()).searchParams.get("limit");
    const limit = raw ? Number(raw) : null;
    requests.history.push(limit);
    return route.fulfill(options.history?.(limit) ?? { json: makeStrategyMonitorHistory(limit ?? undefined) });
  });
  await page.route(monitorEndpoint, async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date");
    requests.monitor.push(date);
    if (options.monitor) return route.fulfill(await options.monitor(date));
    if (!date) return route.fulfill({ json: makeStrategyMonitor() });
    return hasStrategyMonitor(date)
      ? route.fulfill({ json: makeStrategyMonitor(date) })
      : route.fulfill({ status: 404, json: historyNotFoundBody });
  });
  await page.route(summaryEndpoint, (route) => route.fulfill({ json: performanceSummaryFixture }));
  return requests;
}

/** 與頁面相同格式的新台幣金額（無小數），倍率預設 1。 */
function twd(value: number, scale = 1): string {
  return new Intl.NumberFormat("zh-TW", { style: "currency", currency: "TWD", maximumFractionDigits: 0 }).format(
    value * scale,
  );
}

/** 全頁截圖：先捲回頂端並隱藏 Next 開發模式的浮動圖示；附在測試報告，並在設定 STRATEGY_SHOTS_DIR 時另存一份 PNG。 */
async function shot(page: Page, testInfo: TestInfo, name: string) {
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.evaluate(() => window.scrollTo(0, 0));
  const body = await page.screenshot({ fullPage: true });
  await testInfo.attach(name, { body, contentType: "image/png" });
  const dir = process.env.STRATEGY_SHOTS_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), body);
  }
}

function card(page: Page, stockId: string) {
  return page.getByRole("article", { name: `${stockId} 決策`, exact: true });
}

/** 虛擬碼中某條規則的那一行（依 data-rule）。 */
function rule(page: Page, id: string) {
  return page.locator(`#pseudocode li[data-rule="${id}"]`);
}

/**
 * 反覆把假時鐘推進一分多鐘（觸發 SWR 的 60 秒輪詢），直到 read() 至少達到 atLeast。
 * 不用單次 fastForward：它在多個計時器同時到期時只會觸發其中一個。
 */
async function advanceUntil(page: Page, read: () => number, atLeast: number) {
  await expect
    .poll(
      async () => {
        await page.clock.runFor(61_000);
        return read();
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(atLeast);
}

function dateSelect(page: Page) {
  return page.getByLabel("決策日期", { exact: true });
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("策略監控：標題、日期工具列、七個區塊與桌機截圖", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { history: historyLimits } = await mockApi(page);
  await page.goto("/strategy_monitor");

  // 頁首：標題、一句話說明、日期預設最新、處理進度標籤。
  await expect(page.getByRole("navigation", { name: "主導覽" }).getByRole("link", { name: "策略監控" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("heading", { level: 1, name: "策略監控" })).toBeVisible();
  await expect(page.getByText("每個交易日開盤，系統依下面的規則自動決定買賣。")).toBeVisible();
  await expect(dateSelect(page)).toHaveValue(LATEST_DATE);
  await expect(page.getByRole("status").filter({ hasText: `已處理到 ${LATEST_DATE}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "回到最新" })).toHaveCount(0);
  // 日期下拉依月份分組；清單請求：一次只取最近 30 筆（輪詢），一次取完整清單（下拉用）。
  await expect(dateSelect(page).locator("optgroup")).toHaveCount(2);
  await expect(dateSelect(page).locator("optgroup").first()).toHaveAttribute("label", "2026-11");
  expect(historyLimits).toContain(30);
  expect(historyLimits).toContain(null);

  // 七個區塊的標題。
  for (const name of ["今天做了什麼", "交易策略（虛擬碼）", "參數設定", "目前狀態", "最近的決策", "名詞解釋"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }

  // 帳戶總覽：開盤資產、現金前→後、決策後持股市值。
  const account = page.getByLabel("帳戶總覽");
  await expect(account).toContainText(twd(1074580.25));
  await expect(account).toContainText(`${twd(407139.8)}→${twd(456936.25)}`);
  await expect(account).toContainText(twd(617644));

  // 兩檔決策卡：市況標籤、後端一句話（本身不含市況前綴）、委託晶片。
  const first = card(page, "00631L");
  await expect(first).toContainText("🐂 多頭");
  await expect(first).toContainText("不動作：距上次一般買進 11 天，還沒滿 12 天。");
  await expect(first).not.toContainText("多頭 ·");
  await expect(first.locator("[data-side]")).toHaveCount(0);
  const second = card(page, "00830");
  await expect(second).toContainText("🐻 空頭");
  await expect(second).toContainText("空頭停利出場：開盤 20.35 跌破停利線 20.68");
  const sell = second.locator('[data-side="sell"]');
  await expect(sell).toContainText("賣出 2,447 股");
  await expect(sell).toContainText(`@ 20.35 = ${twd(49796.45)}`);

  // 虛擬碼：簡介、停利規則的兩檔標記與說明、觸發委託的標記上色。
  await expect(page.getByText("先賣後買，賣得的錢當天就能拿去買。")).toBeVisible();
  const stop = rule(page, "sell.stop");
  await expect(stop.getByRole("img", { name: "00631L：不成立" })).toBeVisible();
  await expect(stop.getByRole("img", { name: "00830：成立" })).toHaveAttribute("data-fired", "sell");
  await expect(stop).toContainText("開盤 20.35 低於停利線 20.68");

  // 參數設定：每檔一欄，加上兩檔共用的設定。
  const params = page.getByRole("table", { name: "各檔參數" });
  await expect(params.getByRole("row")).toHaveCount(10);
  await expect(params.getByRole("row", { name: "牛熊均線 45 天 240 天", exact: true })).toBeVisible();
  await expect(params.getByRole("row", { name: /^六階跌深門檻/ })).toContainText("34%、46.21%、56.16%");
  await expect(page.getByText("每 14 天一次，剩餘現金的 2%")).toBeVisible();

  // 目前狀態：同一個項目跨股票對齊。
  const state = page.getByRole("table", { name: "決策後各檔的目前狀態" });
  await expect(state.getByRole("row", { name: /^持股 / })).toContainText("5,860 股（57.5%）");
  await expect(state.getByRole("row", { name: /^持股 / })).toContainText("0 股（0.0%）");

  // 預設狀態的桌機全頁截圖（名詞解釋仍收合）。
  const glossary = page.locator("details#glossary");
  await expect(glossary).not.toHaveAttribute("open", "");
  await shot(page, testInfo, "desktop.png");

  // 名詞解釋點開後才看得到內容。
  await glossary.getByRole("heading", { name: "名詞解釋" }).click();
  await expect(glossary.getByText("現金加上所有持股的市值，用今天的開盤價算。")).toBeVisible();
  expect(errors).toEqual([]);
});

test("虛擬碼：成立、不成立、略過各自標記，沒有股票走到的規則變暗", async ({ page }) => {
  await mockApi(page);
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();

  // 各規則的兩檔標記對應 path 的 yes／no／skip／沒走到。
  await expect(rule(page, "regime.bull").getByRole("img", { name: "00631L：成立" })).toBeVisible();
  await expect(rule(page, "regime.bull").getByRole("img", { name: "00830：不成立" })).toBeVisible();
  await expect(rule(page, "regime.bear").getByRole("img", { name: "00631L：略過" })).toBeVisible();
  await expect(rule(page, "regime.bear").getByRole("img", { name: "00830：成立" })).toBeVisible();
  await expect(rule(page, "sell.trim").getByRole("img", { name: "00830：略過" })).toBeVisible();
  await expect(rule(page, "buy.sold_today").getByRole("img", { name: "00830：成立" })).toBeVisible();
  // 00830 賣出後沒有再往下評估，買進規則對它是「沒走到」。
  await expect(rule(page, "buy.bull.regular").getByRole("img", { name: "00830：略過" })).toBeVisible();
  await expect(rule(page, "buy.bull.regular").getByRole("img", { name: "00631L：不成立" })).toBeVisible();

  // 說明只列成立或不成立的項目，並以股票代號開頭；略過的不列。
  await expect(rule(page, "buy.bull.regular")).toContainText("00631L距上次一般買進 11 天 < 12 天");
  await expect(rule(page, "sell.trim")).not.toContainText("今天沒有轉空頭");
  await expect(rule(page, "regime.bull")).toContainText("連續 37 天收盤高於 45 日均線 99.28（需 1 天）");
  await expect(rule(page, "regime.bull")).toContainText("昨收 22.48 低於 240 日均線 22.85");

  // 兩檔都沒走到的規則變暗；有人走到的（含其標題）維持明亮。
  for (const id of ["sell.stop", "regime.bull", "regime.bear", "sell", "buy", "regime", "buy.bull"]) {
    await expect(rule(page, id)).toHaveAttribute("data-reached", "true");
  }
  for (const id of ["sell.trim", "buy.bear", "buy.bear.probe", "buy.bear.regular", "limits", "limits.cap", "limits.min"]) {
    await expect(rule(page, id)).toHaveAttribute("data-reached", "false");
  }
  // 動作文字看上一層規則是否成立：整檔賣出有人成立；賣到剩上限、買進動作沒人成立。
  const action = (text: string) => page.locator("#pseudocode li[data-action]").filter({ hasText: new RegExp(`^${text}$`) });
  await expect(action("整檔賣出。")).toHaveAttribute("data-reached", "true");
  await expect(action("賣到剩空頭持股上限。")).toHaveAttribute("data-reached", "false");
  await expect(action("用剩餘現金的 24% 買進。")).toHaveAttribute("data-reached", "false");
  await expect(action("今天不買。")).toHaveAttribute("data-reached", "true");
});

test("虛擬碼的股票篩選：只留單一股票的標記與說明，全部可恢復", async ({ page }) => {
  await mockApi(page);
  await page.goto("/strategy_monitor");
  const filters = page.getByRole("group", { name: "股票篩選" });
  const stop = rule(page, "sell.stop");
  await expect(stop.getByRole("img")).toHaveCount(2);
  await expect(filters.getByRole("button", { name: "全部", exact: true })).toHaveAttribute("aria-pressed", "true");

  await filters.getByRole("button", { name: "00631L", exact: true }).click();
  await expect(stop.getByRole("img")).toHaveCount(1);
  await expect(stop.getByRole("img", { name: "00631L：不成立" })).toBeVisible();
  await expect(stop).toContainText("高於停利線 88.10");
  await expect(stop).not.toContainText("低於停利線 20.68");
  // 篩成 00631L 後，只有 00830 走到的規則也跟著變暗。
  await expect(rule(page, "regime.bear")).toHaveAttribute("data-reached", "false");
  await expect(rule(page, "buy.sold_today")).toHaveAttribute("data-reached", "true");

  await filters.getByRole("button", { name: "00830", exact: true }).click();
  await expect(stop.getByRole("img")).toHaveCount(1);
  await expect(stop.getByRole("img", { name: "00830：成立" })).toBeVisible();
  await expect(stop).not.toContainText("高於停利線 88.10");
  await expect(rule(page, "buy.bull")).toHaveAttribute("data-reached", "false");

  await filters.getByRole("button", { name: "全部", exact: true }).click();
  await expect(stop.getByRole("img")).toHaveCount(2);
  await expect(rule(page, "buy.bull")).toHaveAttribute("data-reached", "true");
});

test("決策卡的「逐條檢視」把虛擬碼篩到該檔並跳到虛擬碼區", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await mockApi(page);
  await page.goto("/strategy_monitor");
  await card(page, "00830").getByRole("button", { name: /逐條檢視/ }).click();
  const filters = page.getByRole("group", { name: "股票篩選" });
  await expect(filters.getByRole("button", { name: "00830", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rule(page, "sell.stop").getByRole("img")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 2, name: "交易策略（虛擬碼）" })).toBeInViewport();
});

test("前一天、後一天與回到最新：依清單切換決策日，回到最新後恢復跟隨", async ({ page }) => {
  const { monitor: requestedDates } = await mockApi(page);
  await page.goto("/strategy_monitor");
  const select = dateSelect(page);
  const previous = page.getByRole("button", { name: "前一天", exact: true });
  const next = page.getByRole("button", { name: "後一天", exact: true });
  await expect(select).toHaveValue(LATEST_DATE);
  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();

  await previous.click();
  await expect(select).toHaveValue("2026-11-19");
  await expect(card(page, "00631L")).toContainText("開盤 105.30");
  await expect(card(page, "00830")).toContainText("不動作");
  await expect(page.getByRole("button", { name: "回到最新" })).toBeVisible();
  await expect(next).toBeEnabled();
  expect(requestedDates).toContain("2026-11-19");

  // 往回按到最舊一天後，「前一天」停用。
  await select.selectOption("2026-10-12");
  await expect(card(page, "00631L")).toContainText("買進");
  await previous.click();
  await expect(select).toHaveValue("2026-10-08");
  await expect(previous).toBeDisabled();

  // 後一天一路走到最新那天，會回到跟隨最新（不再顯示「回到最新」）。
  await select.selectOption("2026-11-19");
  await next.click();
  await expect(select).toHaveValue(LATEST_DATE);
  await expect(page.getByRole("button", { name: "回到最新" })).toHaveCount(0);
  await expect(card(page, "00830")).toContainText("停利出場");

  await previous.click();
  await page.getByRole("button", { name: "回到最新" }).click();
  await expect(select).toHaveValue(LATEST_DATE);
  await expect(card(page, "00830")).toContainText("停利出場");
});

test("選到試單日：顯示試單委託、觸發規則上色，並標示回放補算", async ({ page }) => {
  await mockApi(page);
  await page.goto("/strategy_monitor");
  await dateSelect(page).selectOption(PROBE_DATE);

  const second = card(page, "00830");
  await expect(second).toContainText("空頭試單第 1 階：開盤 21.40 比近一年最高收盤 24.60 低 13.0%");
  const buy = second.locator('[data-side="buy"]');
  await expect(buy).toContainText("買進 1,197 股");
  await expect(buy).toContainText(`@ 21.40 = ${twd(25615.8)}`);
  await expect(card(page, "00631L").locator("[data-side]")).toHaveCount(0);

  const probe = rule(page, "buy.bear.probe");
  await expect(probe.getByRole("img", { name: "00830：成立" })).toHaveAttribute("data-fired", "buy");
  await expect(probe).toContainText("跌深 13.0% 到了第 1 階");
  // 試單被累計目標縮減，對應的限制規則也亮起。
  await expect(rule(page, "limits.target").getByRole("img", { name: "00830：成立" })).toBeVisible();
  await expect(rule(page, "limits.target")).toContainText("縮減為 1,197 股（原本想買 2,447 股）");
  await expect(rule(page, "limits")).toHaveAttribute("data-reached", "true");
  await expect(page.getByText("回放補算")).toBeVisible();
});

test("最近的決策：預設只列後端標示有成交的日子，可展開不動作的日子，點一列切換日期", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockApi(page);
  await page.goto("/strategy_monitor");
  const rows = page.locator("#recent ul li button");
  await expect(page.getByText("共 30 個決策日")).toBeVisible();

  // 30 天中有 5 天有成交，其餘 25 天（idle）被收起；有成交的片段依 actions 上色，沒成交的不上色。
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText(LATEST_DATE);
  await expect(rows.first()).toContainText("00830 空頭停利賣出 2,447 股");
  await expect(rows.first()).toHaveAttribute("aria-current", "date");
  await expect(rows.first().locator('[data-kind="sell"]')).toHaveText("00830 空頭停利賣出 2,447 股");
  await expect(rows.first().locator('[data-kind="none"]')).toHaveText("00631L 不動作");
  await expect(rows.nth(1).locator('[data-kind="buy"]')).toHaveText("00631L 多頭買進 1,238 股");
  const toggle = page.getByRole("button", { name: "顯示不動作的日子（25）" });
  await toggle.click();
  await expect(rows).toHaveCount(30);
  await expect(page.locator("#recent ul li button [data-idle]")).toHaveCount(25);
  await page.getByRole("button", { name: "只看有買賣的日子" }).click();
  await expect(rows).toHaveCount(5);

  // 點一列：切到該日，並捲回第一個區塊（標題變成「11/09 做了什麼」）。
  await page.locator("#recent").getByRole("button", { name: new RegExp(BUY_DATE) }).click();
  await expect(dateSelect(page)).toHaveValue(BUY_DATE);
  await expect(card(page, "00631L")).toContainText("多頭一般買進");
  await expect(card(page, "00631L").locator('[data-side="buy"]')).toContainText("買進 1,238 股");
  await expect(page.getByRole("heading", { level: 2, name: "11/09 做了什麼" })).toBeInViewport();
  await expect(page.locator("#recent").getByRole("button", { name: new RegExp(BUY_DATE) })).toHaveAttribute(
    "aria-current",
    "date",
  );
});

test("系統回放中：標籤顯示已處理到哪天、行情到哪天", async ({ page }) => {
  await mockApi(page, {
    history: (limit) => ({ json: makeReplayHistory("2026-10-30", limit ?? undefined) }),
    monitor: (date) => ({ json: makeStrategyMonitor(date ?? "2026-10-30") }),
  });
  await page.goto("/strategy_monitor");
  await expect(page.getByRole("status").filter({ hasText: "回放中：已處理到 2026-10-30（行情到 2026-11-20）" })).toBeVisible();
  await expect(dateSelect(page)).toHaveValue("2026-10-30");
  await expect(card(page, "00631L")).toBeVisible();
});

test("尚無決策（503）：仍顯示策略虛擬碼與參數，並說明系統正在回放", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockApi(page, {
    monitor: () => ({ status: 503, json: monitorUnavailableBody }),
    history: () => ({ json: makeEmptyReplayHistory() }),
  });
  await page.goto("/strategy_monitor");

  await expect(page.getByText("系統正在回放歷史，稍後就會出現第一天的決策。")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "回放中：尚未處理（行情到 2026-11-20）" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  // 策略定義不受影響：虛擬碼（沒有標記、不變暗）與參數表照常顯示。
  await expect(rule(page, "sell.stop")).toContainText("今天開盤價比持有高點低了「停利幅度」以上：");
  await expect(rule(page, "sell.stop").getByRole("img")).toHaveCount(0);
  await expect(rule(page, "buy.bear.probe")).toHaveAttribute("data-reached", "true");
  await expect(page.getByRole("table", { name: "各檔參數" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "目前狀態" })).toHaveCount(0);
  await expect(page.getByText("還沒有決策紀錄")).toHaveCount(2);

  await shot(page, testInfo, "unavailable.png");
});

test("指定日期沒有紀錄（404）：顯示說明並可回到最新", async ({ page }) => {
  await mockApi(page, {
    monitor: (date) =>
      date === PROBE_DATE ? { status: 404, json: historyNotFoundBody } : { json: makeStrategyMonitor(date ?? LATEST_DATE) },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await dateSelect(page).selectOption(PROBE_DATE);

  await expect(page.getByText(`${PROBE_DATE} 沒有決策紀錄`)).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(dateSelect(page)).toHaveValue(PROBE_DATE);
  await page.locator("#today").getByRole("button", { name: "回到最新" }).click();
  await expect(dateSelect(page)).toHaveValue(LATEST_DATE);
  await expect(card(page, "00830")).toBeVisible();
});

test("指定日期 404 但沒有 strategy_history_not_found 代碼：當成一般錯誤，不說成沒有紀錄", async ({ page }) => {
  await mockApi(page, {
    monitor: (date) =>
      date === PROBE_DATE ? { status: 404, json: { message: "Not Found" } } : { json: makeStrategyMonitor(date ?? LATEST_DATE) },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await dateSelect(page).selectOption(PROBE_DATE);
  await expect(page.getByText("無法載入決策")).toBeVisible();
  await expect(page.getByText(`${PROBE_DATE} 沒有決策紀錄`)).toHaveCount(0);
});

test("讀取決策失敗：顯示錯誤，重新載入後恢復；錯誤用警示色而不是漲跌的綠或紅", async ({ page }) => {
  let requests = 0;
  await mockApi(page, {
    monitor: () => {
      requests += 1;
      return requests === 1 ? { status: 500, json: { error: "boom" } } : { json: makeStrategyMonitor() };
    },
  });
  await page.goto("/strategy_monitor");
  await expect(page.getByText("無法載入決策")).toBeVisible();
  // 錯誤標題的顏色是警示色，不是台股漲跌的綠（loss）或紅（profit）。
  const colors = await page.evaluate(() => {
    const probe = (token: string) => {
      const el = document.createElement("span");
      el.style.color = `var(${token})`;
      document.body.appendChild(el);
      const color = getComputedStyle(el).color;
      el.remove();
      return color;
    };
    const title = document.querySelector('#today [data-tone="error"] p');
    return {
      title: title ? getComputedStyle(title).color : "",
      warn: probe("--color-warn"),
      loss: probe("--color-loss"),
      profit: probe("--color-profit"),
    };
  });
  expect(colors.title).toBe(colors.warn);
  expect(colors.title).not.toBe(colors.loss);
  expect(colors.title).not.toBe(colors.profit);
  // 決策失敗不影響策略虛擬碼與參數。
  await expect(page.getByRole("table", { name: "各檔參數" })).toBeVisible();
  await page.getByRole("button", { name: "重新載入", exact: true }).click();
  await expect(card(page, "00830")).toBeVisible();
  expect(requests).toBeGreaterThanOrEqual(2);
});

test("後端資料版本不是 2：顯示不相容訊息，不渲染其他內容", async ({ page }) => {
  await mockApi(page, {
    monitor: () => ({ json: { ...makeStrategyMonitor(), schema_version: 3 } satisfies StrategyMonitor }),
  });
  await page.goto("/strategy_monitor");
  await expect(page.getByText("策略資料版本不相容")).toBeVisible();
  await expect(page.getByText("後端的資料版本是 3，這個畫面只支援版本 2")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "交易策略（虛擬碼）" })).toHaveCount(0);
});

test("策略定義讀取失敗：決策仍顯示，虛擬碼與參數區可重試", async ({ page }) => {
  let requests = 0;
  await mockApi(page, {
    definition: () => {
      requests += 1;
      return requests === 1 ? { status: 500, json: { error: "boom" } } : { json: makeStrategyDefinition() };
    },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByText("無法載入策略說明")).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 2, name: "名詞解釋" })).toHaveCount(0);
  await page.getByRole("button", { name: "重新載入", exact: true }).first().click();
  await expect(page.getByRole("table", { name: "各檔參數" })).toBeVisible();
  await expect(rule(page, "sell.stop")).toBeVisible();
  await expect(page.getByText("無法載入策略說明")).toHaveCount(0);
});

test("決策日清單讀取失敗：最新決策仍顯示，重試後可選歷史日期", async ({ page }) => {
  let failing = true;
  await mockApi(page, {
    history: (limit) =>
      failing
        ? { status: 503, json: { error: "temporary" } }
        : { json: makeStrategyMonitorHistory(limit ?? undefined) },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByText("決策日清單暫時無法載入")).toBeVisible();
  await expect(page.getByText("無法載入決策清單")).toBeVisible();
  await expect(page.getByRole("button", { name: "前一天", exact: true })).toBeDisabled();

  failing = false;
  await page.getByRole("alert").getByRole("button", { name: "重試" }).click();
  await expect(page.getByText("決策日清單暫時無法載入")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "前一天", exact: true })).toBeEnabled();
  await expect(dateSelect(page).locator(`option[value="${PROBE_DATE}"]`)).toHaveCount(1);
});

test("只有完整清單讀取失敗：最近的決策照常顯示，日期下拉先用最近一段，重試後補齊", async ({ page }) => {
  let fullFails = true;
  await mockApi(page, {
    history: (limit) =>
      limit === null && fullFails
        ? { status: 503, json: { error: "temporary" } }
        : { json: makeLongStrategyMonitorHistory(1800, limit ?? undefined) },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByText("決策日清單暫時無法載入")).toBeVisible();
  // 輕量請求照常：處理進度標籤與最近的決策都在；下拉只有最近 30 筆。
  await expect(page.getByRole("status").filter({ hasText: `已處理到 ${LATEST_DATE}` })).toBeVisible();
  await expect(page.locator("#recent ul li button")).toHaveCount(5);
  await expect(dateSelect(page).locator("option")).toHaveCount(30);

  fullFails = false;
  await page.getByRole("alert").getByRole("button", { name: "重試" }).click();
  await expect(page.getByText("決策日清單暫時無法載入")).toHaveCount(0);
  await expect(dateSelect(page).locator("option")).toHaveCount(1800);
});

test("決策日很多時：輪詢只取最近 30 筆，完整清單另讀一次給日期下拉，標題說明共有多少", async ({ page }) => {
  const long = makeLongStrategyMonitorHistory();
  const { history: limits } = await mockApi(page, {
    history: (limit) => ({ json: makeLongStrategyMonitorHistory(1800, limit ?? undefined) }),
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByText("最近 30 個決策日（共 1,800）")).toBeVisible();
  const select = dateSelect(page);
  await expect(select.locator("option")).toHaveCount(1800);
  expect(limits.filter((value) => value === 30).length).toBeGreaterThanOrEqual(1);
  expect(limits.filter((value) => value === null)).toHaveLength(1);

  // 可以從完整清單選到很舊的一天（mock 沒有那天的快照，所以是 404 的說明）；它已是最舊一天，前一天停用。
  await select.selectOption(long.oldest_date);
  await expect(page.getByText(`${long.oldest_date} 沒有決策紀錄`)).toBeVisible();
  await expect(page.getByRole("button", { name: "前一天", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "後一天", exact: true })).toBeEnabled();
});

test("輕量輪詢回報有新決策日時，才重抓一次完整清單", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-20T10:00:00+08:00") });
  const newDay: StrategyHistoryEntry = {
    decision_date: "2026-11-23",
    execution_mode: "live",
    recorded_at: "2026-11-23T01:10:00Z",
    summary: "00631L 不動作；00830 不動作",
    idle: true,
    actions: [],
  };
  let arrived = false;
  const respond = (limit: number | null): Reply => {
    const base = makeStrategyMonitorHistory();
    const entries = arrived ? [newDay, ...base.entries] : base.entries;
    const history: StrategyMonitorHistory = {
      ...base,
      entries: limit ? entries.slice(0, limit) : entries,
      total: entries.length,
      newest_date: entries[0].decision_date,
      last_processed_date: entries[0].decision_date,
      latest_market_date: entries[0].decision_date,
    };
    return { json: history };
  };
  const { history: limits } = await mockApi(page, { history: respond });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  // 兩個清單請求都回來之後再動時鐘，輪詢的計時器才排好。
  await expect(page.getByRole("status").filter({ hasText: `已處理到 ${LATEST_DATE}` })).toBeVisible();
  await expect(dateSelect(page).locator("option")).toHaveCount(30);
  const fullCalls = () => limits.filter((value) => value === null).length;
  const recentCalls = () => limits.filter((value) => value === 30).length;
  expect(fullCalls()).toBe(1);

  // 沒有新決策日：輪詢照常進行，完整清單不重抓。
  await advanceUntil(page, recentCalls, 2);
  expect(fullCalls()).toBe(1);

  // 新決策日出現：下一次輪詢回報 total 變了，才重抓完整清單，下拉出現新日期。
  arrived = true;
  await advanceUntil(page, fullCalls, 2);
  expect(fullCalls()).toBe(2);
  await expect(dateSelect(page).locator('option[value="2026-11-23"]')).toHaveCount(1);
});

test("最近的決策的收合與上色只看 idle 與 actions，不解讀 summary 文字", async ({ page }) => {
  const base = makeStrategyMonitorHistory();
  const entries: StrategyHistoryEntry[] = [
    base.entries[0],
    // 文字寫了賣出，但後端標示 idle、沒有 actions：預設收起，展開後也不上色。
    { ...base.entries[1], summary: "00631L 不動作；00830 空頭停利賣出 1 股", idle: true, actions: [] },
    // 文字寫兩檔都不動作，但後端標示有成交：照樣列出。
    {
      ...base.entries[2],
      summary: "兩檔都不動作",
      idle: false,
      actions: [{ stock_id: "00830", side: "buy", rule: "buy.bear.regular" }],
    },
    // 片段提到哪一檔有成交，就依該筆的買賣方向上色。
    {
      ...base.entries[3],
      summary: "00631L 補買；00830 不動作",
      idle: false,
      actions: [{ stock_id: "00631L", side: "buy", rule: "buy.bull.regular" }],
    },
  ];
  await mockApi(page, {
    history: (limit) => ({
      json: {
        ...base,
        entries: limit ? entries.slice(0, limit) : entries,
        total: entries.length,
      } satisfies StrategyMonitorHistory,
    }),
  });
  await page.goto("/strategy_monitor");
  const rows = page.locator("#recent ul li button");
  await expect(rows).toHaveCount(3);
  await expect(page.locator("#recent").getByText("00830 空頭停利賣出 1 股")).toHaveCount(0);
  await expect(rows.nth(1)).toContainText("兩檔都不動作");
  await expect(rows.nth(1).locator('[data-kind="buy"], [data-kind="sell"]')).toHaveCount(0);
  await expect(rows.nth(2).locator('[data-kind="buy"]')).toHaveText("00631L 補買");
  await expect(rows.nth(2).locator('[data-kind="none"]')).toHaveText("00830 不動作");

  await page.getByRole("button", { name: /顯示不動作的日子（1）/ }).click();
  await expect(rows).toHaveCount(4);
  const misleading = rows.nth(1);
  await expect(misleading).toContainText("00830 空頭停利賣出 1 股");
  await expect(misleading.locator('[data-kind="sell"]')).toHaveCount(0);
  await expect(misleading.locator("[data-idle]")).toHaveCount(1);
});

test("載入中顯示骨架，決策回來後換成卡片", async ({ page }) => {
  let release: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockApi(page, {
    monitor: async () => {
      await pending;
      return { json: makeStrategyMonitor() };
    },
  });
  await page.goto("/strategy_monitor");
  try {
    await expect(page.getByRole("status", { name: "載入決策" })).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(page.getByRole("table", { name: "各檔參數" })).toBeVisible();
  } finally {
    release?.();
  }
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByRole("status", { name: "載入決策" })).toHaveCount(0);
});

test("00830 當天沒有行情：卡片顯示無法評估，價格是破折號而不是 0", async ({ page }) => {
  await mockApi(page, { monitor: () => ({ json: makeUnavailableStockMonitor() }) });
  await page.goto("/strategy_monitor");
  const second = card(page, "00830");
  await expect(second).toContainText("無法評估");
  await expect(second).toContainText("開盤 —");
  await expect(second).toContainText("不動作：今天沒有 00830 的開盤行情。");
  await expect(second).not.toContainText("NaN");
  await expect(second.locator("[data-side]")).toHaveCount(0);
  // 沒有狀態的欄位在狀態表顯示破折號。
  await expect(page.getByRole("table", { name: "決策後各檔的目前狀態" }).getByRole("row", { name: /^持股 / })).toContainText("—");
});

test("全域金額倍率只改帳戶與委託金額，不改股價、股數與百分比", async ({ page }) => {
  await mockApi(page);
  await page.goto("/strategy_monitor");
  const account = page.getByLabel("帳戶總覽");
  await expect(account).toContainText(twd(1074580.25));

  await page.getByRole("button", { name: /金額.*1×/ }).click();
  const settings = page.getByRole("dialog", { name: "金額縮放倍率" });
  await settings.getByLabel("手動設定倍率", { exact: true }).fill("10");
  await settings.getByRole("button", { name: "套用", exact: true }).click();
  await expect(settings.getByRole("status")).toContainText("已套用 10×");
  await settings.getByRole("button", { name: "關閉設定" }).click();

  await expect(account).toContainText(twd(1074580.25, 10));
  await expect(account).toContainText(`${twd(407139.8, 10)}→${twd(456936.25, 10)}`);
  const sell = card(page, "00830").locator('[data-side="sell"]');
  await expect(sell).toContainText(`@ 20.35 = ${twd(49796.45, 10)}`);
  await expect(sell).toContainText("賣出 2,447 股");
  await expect(card(page, "00631L")).toContainText("開盤 105.40");
  await expect(page.getByRole("table", { name: "決策後各檔的目前狀態" })).toContainText("5,860 股（57.5%）");
});

test("背景更新不會把使用者選定的歷史日期切回最新", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-20T10:00:00+08:00") });
  let recentRequests = 0;
  await mockApi(page, {
    history: (limit) => {
      if (limit) recentRequests += 1;
      return { json: makeStrategyMonitorHistory(limit ?? undefined) };
    },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await dateSelect(page).selectOption(PROBE_DATE);
  await expect(card(page, "00830")).toContainText("空頭試單第 1 階");

  await advanceUntil(page, () => recentRequests, 2);
  await expect(dateSelect(page)).toHaveValue(PROBE_DATE);
  await expect(card(page, "00830")).toContainText("空頭試單第 1 階");
  await expect(card(page, "00830")).not.toContainText("停利出場");
});

test("自動最新的背景更新失敗：保留上次的決策並提示", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-20T10:00:00+08:00") });
  let requests = 0;
  await mockApi(page, {
    monitor: () => {
      requests += 1;
      return requests === 1 ? { json: makeStrategyMonitor() } : { status: 503, json: { error: "temporary" } };
    },
  });
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toContainText("停利出場");

  await advanceUntil(page, () => requests, 2);
  await expect(page.getByRole("alert").filter({ hasText: "更新失敗" })).toBeVisible();
  await expect(dateSelect(page)).toHaveValue(LATEST_DATE);
  await expect(card(page, "00830")).toContainText("停利出場");
});

test("手機版（390px）：沒有水平溢位，表格仍並排對照兩檔，標記換行顯示", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "主導覽" }).getByRole("link", { name: "策略監控" })).toBeInViewport();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

  // 預設狀態的手機全頁截圖（名詞解釋與不動作清單都還收合）。
  await shot(page, testInfo, "mobile.png");

  // 參數表在窄螢幕仍是表格：兩檔的欄標題都在畫面內，同一列的兩個值左右並排。
  const params = page.getByRole("table", { name: "各檔參數" });
  await params.scrollIntoViewIfNeeded();
  await expect(params.getByRole("columnheader", { name: "00631L" })).toBeInViewport();
  await expect(params.getByRole("columnheader", { name: "00830" })).toBeInViewport();
  const row = params.getByRole("row", { name: "牛熊均線 45 天 240 天", exact: true });
  const [left, right] = await Promise.all([
    row.getByRole("cell").nth(0).boundingBox(),
    row.getByRole("cell").nth(1).boundingBox(),
  ]);
  expect(left && right && Math.abs(left.y - right.y) < 2 && right.x > left.x).toBe(true);

  // 展開名詞、切換過去日期與展開不動作清單後仍無溢位。
  await page.locator("details#glossary").getByRole("heading", { name: "名詞解釋" }).click();
  await dateSelect(page).selectOption(PROBE_DATE);
  await expect(card(page, "00830")).toContainText("空頭試單第 1 階");
  await page.getByRole("button", { name: /顯示不動作的日子/ }).click();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "回到最新" }).first().click();
  await expect(card(page, "00830")).toContainText("停利出場");
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
});
