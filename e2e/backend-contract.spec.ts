/**
 * 後端契約 e2e：三支策略監控端點都以後端依真實行情、由實際 formatter 產生的 JSON 原檔回應
 * （e2e/backend-contract/，原封複製自 stockbot-long-backend 的 internal/dto/testdata/），
 * 確認頁面能完整渲染這份真實輸出，不會落入不相容或錯誤狀態。
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { mockBackend } from "./mock-backend";
import { historyNotFoundBody } from "./strategy-fixture";
import {
  amount,
  card,
  currentPrice,
  dateSelect,
  fixToday,
  horizontalOverflow,
  rule,
  shot,
  twd,
  verdict,
} from "./strategy-helpers";

/** 真實輸出的決策日（快照檔只有這一天）。 */
const DECISION_DATE = "2026-11-18";

/** 讀取契約 JSON 原檔文字（不解析、不改寫，直接當回應 body）。 */
function contractFile(name: string): string {
  return readFileSync(join(__dirname, "backend-contract", name), "utf8");
}

/** mock 收到的請求參數：快照的 date、清單的 limit（沒帶為 null）。 */
interface Requests {
  monitor: Array<string | null>;
  history: Array<number | null>;
}

/** 策略監控的三支端點都用契約原檔回應；快照檔只有決策日當天，其他日期回後端的 404 錯誤 body。 */
async function mockRealBackend(page: Page): Promise<Requests> {
  const requests: Requests = { monitor: [], history: [] };
  await mockBackend(page, {
    get_strategy_definition: () => ({ body: contractFile("strategy_definition.json") }),
    get_strategy_monitor_history: (url) => {
      const raw = url.searchParams.get("limit");
      requests.history.push(raw ? Number(raw) : null);
      return { body: contractFile("strategy_monitor_history.json") };
    },
    get_strategy_monitor: (url) => {
      const date = url.searchParams.get("date");
      requests.monitor.push(date);
      return !date || date === DECISION_DATE
        ? { body: contractFile("strategy_monitor_v2.json") }
        : { status: 404, json: historyNotFoundBody };
    },
  });
  return requests;
}

test("後端真實輸出：頁面完整渲染，沒有不相容或錯誤狀態", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixToday(page, DECISION_DATE);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // 只收頁面自己的錯誤（React 警告、例外），不收字型或圖示的資源載入失敗。
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      errors.push(message.text());
    }
  });
  const requests = await mockRealBackend(page);
  await page.goto("/strategy_monitor");

  // 沒有任何不相容、錯誤或殘缺資料的跡象。
  await expect(card(page, "00830")).toBeVisible();
  await expect(page.getByText("策略資料版本不相容")).toHaveCount(0);
  await expect(page.getByText("無法載入")).toHaveCount(0);
  // Next 的路由播報元件（role="alert"）在 main 之外，只檢查頁面內容區。
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/undefined|NaN|\[object|null/);

  // 頁首：日期預設最新、處理進度、日期下拉用清單（依月份分組，標示最新與回放）。
  await expect(page.getByRole("heading", { level: 1, name: "策略監控" })).toBeVisible();
  await expect(dateSelect(page)).toHaveValue(DECISION_DATE);
  await expect(page.getByRole("status").filter({ hasText: "已處理到 2026-11-18" })).toBeVisible();
  await expect(dateSelect(page).locator("option")).toHaveCount(7);
  await expect(dateSelect(page).locator("optgroup")).toHaveCount(1);
  await expect(dateSelect(page).locator("option").first()).toHaveText("2026-11-18 · 最新");
  await expect(dateSelect(page).locator("option").nth(1)).toHaveText("2026-11-17 · 回放");
  expect(requests.history).toContain(30);
  expect(requests.history).toContain(null);
  expect(requests.monitor).toEqual([null]);

  // 今天做了什麼：帳戶總覽與兩張決策卡。
  await expect(page.getByRole("heading", { level: 2, name: "今天做了什麼" })).toBeVisible();
  await expect(page.locator("#today")).toContainText("2026-11-18 開盤決策 · 指標用到 2026-11-17 收盤 · 記錄於 11/18 09:15（台北）");
  const account = page.getByLabel("帳戶總覽");
  await expect(account).toContainText(amount(1065361.85));
  await expect(account).toContainText(`${amount(905969.5)}→${amount(887832)}`);
  await expect(account).toContainText(amount(177529.85));

  const first = card(page, "00631L");
  await expect(first.getByText("空頭", { exact: true })).toBeVisible();
  await expect(currentPrice(page, "00631L", "28.00")).toBeVisible();
  await expect(first).toContainText("不動作：停利後封鎖中，等跌到新的一階或變回多頭。");
  await expect(first.locator("[data-side]")).toHaveCount(0);
  const second = card(page, "00830");
  await expect(second.getByText("空頭", { exact: true })).toBeVisible();
  await expect(currentPrice(page, "00830", "72.55")).toBeVisible();
  await expect(second).toContainText("空頭一般買進：距上次一般買進 29 天（≥ 14 天），開盤 72.55 低於短均線 72.81；用剩餘現金的 2%。");
  const chip = second.locator('[data-side="buy"]');
  await expect(chip).toContainText("買進 250 股");
  await expect(chip).toContainText(`@ 72.55 = ${twd(18137.5)}`);
  // 關鍵價位由高到低：停利線只有持股的 00830 有，00631L 還在等更深的階。
  const ladder = (stockId: string) => page.getByRole("table", { name: `${stockId} 關鍵價位` });
  await expect(ladder("00830").getByRole("row", { name: /^67\.71 −6\.7% 停利線/ })).toBeVisible();
  await expect(ladder("00631L").getByRole("row", { name: /停利線/ })).toHaveCount(0);
  await expect(ladder("00631L").getByRole("row", { name: /第 4 階試單/ })).toBeVisible();

  // 交易策略（虛擬碼）：簡介、各檔標記、說明、變暗與觸發委託。
  await expect(page.getByText("先賣後買，賣得的錢當天就能拿去買。")).toBeVisible();
  await expect(rule(page, "regime.bull").getByRole("img", { name: "00631L：不成立" })).toBeVisible();
  await expect(rule(page, "regime.bull").getByRole("img", { name: "00830：不成立" })).toBeVisible();
  await expect(rule(page, "regime.bull")).toContainText("最新收盤 26.86 沒有高於 45 日均線 35.79");
  await expect(rule(page, "regime.bull")).toContainText("最新收盤 71.00 沒有高於 240 日均線 73.66");
  await expect(rule(page, "regime.bear").getByRole("img", { name: "00631L：成立" })).toBeVisible();
  await expect(rule(page, "regime.bear").getByRole("img", { name: "00830：成立" })).toBeVisible();
  // 00631L 沒有持股：賣出規則對它是略過並寫出原因，只有 00830 評估了停利線。
  await expect(rule(page, "sell.stop").getByRole("img", { name: "00631L：略過" })).toBeVisible();
  await expect(rule(page, "sell.stop").getByRole("img", { name: "00830：不成立" })).toBeVisible();
  await expect(verdict(page, "sell.stop", "00830")).toContainText("開盤 72.55 高於停利線 67.71");
  await expect(verdict(page, "sell.stop", "00631L")).toContainText("沒有持股");
  // 空頭分支：00631L 被封鎖；00830 一般買進成交，該規則與其動作行標示為買進。
  await expect(rule(page, "buy.bear.blocked").getByRole("img", { name: "00631L：成立" })).toBeVisible();
  await expect(rule(page, "buy.bear.blocked").getByRole("img", { name: "00830：不成立" })).toBeVisible();
  const regular = rule(page, "buy.bear.regular");
  await expect(regular.getByRole("img", { name: "00830：成立" })).toHaveAttribute("data-fired", "buy");
  await expect(regular).toContainText("買進 250 股");
  await expect(regular).not.toContainText("$");
  const fired = page.locator("#pseudocode tr[data-action][data-fired='buy']");
  await expect(fired.getByRole("rowheader")).toHaveText("用剩餘現金的 2% 買進。");
  await expect(fired).toContainText("買進 250 股，每股 72.55");
  await expect(rule(page, "buy.bear.probe")).toContainText("跌深 27.9% 在第 2 階，這段空頭已試到第 3 階，沒有新的一階");
  // 沒有任何一檔走到的規則變暗；有走到的（含標題）維持明亮。
  for (const id of ["buy.bull", "buy.bull.regular", "limits", "limits.cap", "limits.target", "limits.daily", "limits.min"]) {
    await expect(rule(page, id)).toHaveAttribute("data-reached", "false");
  }
  for (const id of ["regime", "regime.bull", "sell", "sell.stop", "sell.trim", "buy", "buy.bear", "buy.bear.regular"]) {
    await expect(rule(page, id)).toHaveAttribute("data-reached", "true");
  }

  // 參數設定：每檔一欄，加上兩檔共用的設定。
  const params = page.getByRole("table", { name: "各檔參數" });
  await expect(params.getByRole("row")).toHaveCount(10);
  await expect(params.getByRole("row", { name: "牛熊均線 45 天 240 天", exact: true })).toBeVisible();
  await expect(params.getByRole("row", { name: "停利幅度（多頭／空頭） 18%／16% 16%／8.5%", exact: true })).toBeVisible();
  await expect(params.getByRole("row", { name: /^六階跌深門檻/ })).toContainText("12%、20%、28%、36%、44%、55%");
  await expect(params.getByRole("row", { name: /^空頭持股上限/ })).toContainText("00631L 與多頭上限相同，所以不會減碼");
  await expect(page.getByText("一次投入，之後不再加碼")).toBeVisible();
  // 虛擬碼、參數、狀態區的文字都不含金額符號：金額只出現在帳戶與委託，倍率才能一起縮放。
  for (const id of ["pseudocode", "params", "state"]) await expect(page.locator(`#${id}`)).not.toContainText("$");

  // 目前狀態：八個項目跨股票對齊。
  const state = page.getByRole("table", { name: "決策後各檔的目前狀態" });
  await expect(state.getByRole("row")).toHaveCount(9);
  await expect(state.getByRole("row", { name: /^持股 / })).toContainText("無持股");
  await expect(state.getByRole("row", { name: /^持股 / })).toContainText("2,447 股（16.7%）");
  await expect(state.getByRole("row", { name: /^停利線 / })).toContainText("目前沒有持股");
  await expect(state.getByRole("row", { name: /^停利線 / })).toContainText("持有高點 74.00 ×（1−8.5%）");
  await expect(state.getByRole("row", { name: /^停利後封鎖 / })).toContainText("封鎖中");
  await expect(state.getByRole("row", { name: /^下次一般買進 / })).toContainText("2026-11-23 起");
  await expect(state.getByRole("row", { name: /^下次一般買進 / })).toContainText("2026-12-02 起");

  // 最近的決策：只取了最近 7 筆（共 1,837）；預設只列有成交的 3 天，成交片段依 actions 上色。
  await expect(page.locator("#recent")).toContainText("近 7 天，共 1,837 天");
  const rows = page.locator("#recent ul li button");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toHaveAttribute("aria-current", "date");
  await expect(rows.first().locator('[data-kind="buy"]')).toHaveText("00830 空頭買進 250 股");
  await expect(rows.first()).not.toContainText("00631L 不動作");
  await expect(page.locator("#recent li")).toHaveText([/^11\/18/, "以下由歷史行情回放補算", /^11\/17/, /^11\/16/]);
  await expect(rows.nth(1).locator('[data-kind="sell"]')).toHaveText("00631L 空頭停利賣出 2,861 股");
  await expect(rows.nth(1).locator('[data-kind="buy"]')).toHaveText("00830 空頭試單第 3 階 1,241 股");

  // 名詞解釋與頁尾版本。
  await expect(page.locator("details#glossary")).toContainText("11 項");
  await expect(page.getByText("牛熊階梯策略 · 版本 9f2c1ab:5d0e7b3c91a4")).toBeVisible();

  // 預設狀態（不動作的日子與名詞解釋都還收合）的全頁截圖。
  await shot(page, testInfo, "desktop-real.png");

  // 展開不動作的日子：另外 4 天都是 idle，整列淡化。
  await page.getByRole("button", { name: "顯示不動作的日子（4）" }).click();
  await expect(rows).toHaveCount(7);
  await expect(rows.last().locator("[data-idle]")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("後端真實輸出：全域金額倍率一起放大帳戶與委託，文字裡沒有殘留的未縮放金額", async ({ page }) => {
  await mockRealBackend(page);
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();

  await page.getByRole("button", { name: /金額.*1×/ }).click();
  const settings = page.getByRole("dialog", { name: "金額縮放倍率" });
  await settings.getByLabel("手動設定倍率", { exact: true }).fill("10");
  await settings.getByRole("button", { name: "套用", exact: true }).click();
  await expect(settings.getByRole("status")).toContainText("已套用 10×");
  await settings.getByRole("button", { name: "關閉設定" }).click();

  const chip = card(page, "00830").locator('[data-side="buy"]');
  await expect(page.getByLabel("帳戶總覽")).toContainText(amount(1065361.85, 10));
  await expect(chip).toContainText(`@ 72.55 = ${twd(18137.5, 10)}`);
  // 股數與價格不縮放；後端文字裡沒有金額，所以頁面上不會同時出現放大前後兩種金額。
  await expect(chip).toContainText("買進 250 股");
  await expect(rule(page, "buy.bear.regular")).toContainText("買進 250 股");
  await expect(page.locator("#today")).not.toContainText(twd(18137.5));
  for (const id of ["pseudocode", "params", "state"]) await expect(page.locator(`#${id}`)).not.toContainText("$");
});

test("後端真實輸出：手機寬度沒有水平溢位，往回選到沒有快照的日期有清楚說明", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests = await mockRealBackend(page);
  await page.goto("/strategy_monitor");
  await expect(card(page, "00830")).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  await page.locator("details#glossary").getByRole("heading", { name: "名詞解釋" }).click();
  await page.getByRole("button", { name: /顯示不動作的日子/ }).click();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

  // 清單裡有 11-17，但快照檔只有 11-18：選到 11-17 時後端回 404（strategy_history_not_found），頁面顯示沒有紀錄而不是壞掉。
  await dateSelect(page).selectOption("2026-11-17");
  await expect(page.getByText("2026-11-17 沒有決策紀錄")).toBeVisible();
  expect(requests.monitor).toContain("2026-11-17");
  await page.locator("#today").getByRole("button", { name: "回到最新" }).click();
  await expect(card(page, "00830")).toBeVisible();
});
