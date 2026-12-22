/**
 * 策略監控的 mock 資料：欄位完全依後端契約（definition / monitor / history 三支端點）。
 * 兩檔股票、30 個決策日；其中 11-20 為 00830 停利出場（00631L 不動作）、10-14 為 00830 試單、
 * 其餘為 00631L 一般買進與不動作的日子。每日帳戶金額由同一份腳本化帳本推算，彼此一致。
 * 同時供 Playwright e2e、單元測試與本機 mock 後端（scripts/mock-backend.mjs）使用。
 */

import type {
  StepStatus,
  StrategyAccount,
  StrategyDefinition,
  StrategyHistoryAction,
  StrategyHistoryEntry,
  StrategyLevel,
  StrategyMonitor,
  StrategyMonitorHistory,
  StrategyMonitorStock,
  StrategyOrder,
  StrategyStateItem,
  StrategyStep,
} from "../src/lib/api/strategy-types";

/** mock 的策略版本（APP_COMMIT:設定雜湊前 12 碼）。 */
export const STRATEGY_VERSION = "3f9a2c1:5d8e0b7a41c9";

/** 後端「尚無決策快照」的 503 回應 body。 */
export const monitorUnavailableBody = { error: "strategy_monitor_unavailable" };

/** 後端「該日期沒有決策紀錄」的 404 回應 body。 */
export const historyNotFoundBody = { error: "strategy_history_not_found" };

/** 策略定義：虛擬碼行、參數表、共用設定與名詞（DESIGN §5 / §6）。 */
export const strategyDefinitionFixture: StrategyDefinition = {
  strategy_version: STRATEGY_VERSION,
  name: "牛熊階梯策略",
  intro: ["每個交易日開盤，依序做三件事。", "先賣後買，賣得的錢當天就能拿去買。"],
  lines: [
    { depth: 0, id: "regime", text: "一、判斷每一檔是多頭還是空頭" },
    { depth: 1, id: "regime.bull", text: "最近連續「翻多確認天數」天的收盤都高於牛熊均線：多頭。" },
    { depth: 1, id: "regime.bear", text: "否則：空頭。只要有一天收在均線以下就翻空，不用等。" },
    { depth: 0, id: "sell", text: "二、有持股的，檢查要不要賣" },
    { depth: 1, id: "sell.stop", text: "今天開盤價比持有高點低了「停利幅度」以上：" },
    { depth: 2, id: "", text: "整檔賣出。" },
    { depth: 1, id: "sell.trim", text: "由多頭變成空頭，而且持股超過「空頭持股上限」：" },
    { depth: 2, id: "", text: "賣到剩空頭持股上限。" },
    { depth: 0, id: "buy", text: "三、檢查要不要買（先看 00631L，再看 00830）" },
    { depth: 1, id: "buy.sold_today", text: "今天賣過這一檔：" },
    { depth: 2, id: "", text: "今天不買。" },
    { depth: 1, id: "buy.cooldown", text: "停利後還沒滿「停利後冷卻」天數：" },
    { depth: 2, id: "", text: "不買。" },
    { depth: 1, id: "buy.bull", text: "這一檔是多頭：" },
    {
      depth: 2,
      id: "buy.bull.regular",
      text: "距上次一般買進已滿「多頭買進間隔」，而且開盤價沒有比短均線高出「多頭買價帶寬」以上：",
    },
    { depth: 3, id: "", text: "用剩餘現金的 24% 買進。" },
    { depth: 1, id: "buy.bear", text: "這一檔是空頭：" },
    { depth: 2, id: "buy.bear.probe", text: "跌深到了這一段空頭還沒試過的新一階：" },
    { depth: 3, id: "", text: "試單一筆，金額看是第幾階。" },
    { depth: 2, id: "buy.bear.blocked", text: "不然，如果停利之後還沒有再買過：" },
    { depth: 3, id: "", text: "不買。等跌到新的一階，或變回多頭。" },
    { depth: 2, id: "buy.bear.regular", text: "不然，距上次一般買進已滿 14 天，而且開盤價低於短均線：" },
    { depth: 3, id: "", text: "用剩餘現金的 2% 買進。" },
    { depth: 0, id: "limits", text: "每一筆買進都要守的限制" },
    { depth: 1, id: "limits.cap", text: "一般買進：買完後這一檔不能超過持股上限。" },
    { depth: 1, id: "limits.target", text: "試單：買完後這一檔不能超過該階的累計目標。" },
    { depth: 1, id: "limits.daily", text: "單日單檔最多買資產的 15%。" },
    { depth: 1, id: "limits.min", text: "金額不到資產的 0.5% 就補到 0.5%；補不到就不買。" },
  ],
  stocks: ["00631L", "00830"],
  params: [
    { id: "regime_ma_window", label: "牛熊均線", values: ["45 天", "240 天"], note: "" },
    { id: "confirm_days", label: "翻多確認天數", values: ["1 天", "4 天"], note: "牛熊均線天數 ÷ 60，四捨五入，至少 1 天" },
    { id: "entry_ma_window", label: "短均線", values: ["6 天", "10 天"] },
    { id: "bull_buy_interval", label: "多頭買進間隔", values: ["12 天", "14 天"] },
    { id: "bull_buy_band", label: "多頭買價帶寬", values: ["14%", "8%"], note: "開盤價最多可高出短均線多少" },
    { id: "trail_stop", label: "停利幅度（多頭／空頭）", values: ["18%／16%", "16%／8.5%"] },
    { id: "stop_cooldown", label: "停利後冷卻", values: ["1 天", "11 天"], note: "1 天＝只有停利當天" },
    { id: "bear_cap", label: "空頭持股上限", values: ["60%", "14.19%"], note: "00631L 與多頭上限相同，所以不會減碼" },
    {
      id: "ladder_thresholds",
      label: "六階跌深門檻",
      values: ["34%、46.21%、56.16%、64.27%、70.88%、76.27%", "12%、20%、28%、36%、44%、55%"],
      note: "跌深＝開盤價比近一年最高收盤低多少",
    },
  ],
  shared: [
    { label: "多頭一般買進", value: "剩餘現金的 24%" },
    { label: "空頭一般買進", value: "每 14 天一次，剩餘現金的 2%" },
    { label: "試單金額（第 1–6 階）", value: "資產的 4.93%、6.58%、8.22%、10.68%、13.15%、16.44%" },
    { label: "累計目標（第 1–6 階）", value: "資產的 4.93%、11.51%、19.73%、30.41%、43.56%、60%" },
    { label: "多頭持股上限", value: "資產的 60%" },
    { label: "單日單檔最多買", value: "資產的 15%" },
    { label: "每筆至少", value: "資產的 0.5%" },
    { label: "起始資金", value: "一次投入，之後不再加碼" },
  ],
  glossary: [
    { term: "資產", meaning: "現金加上所有持股的市值，用今天的開盤價算。" },
    { term: "牛熊均線、短均線", meaning: "最近幾天收盤價的平均，只算到昨天。天數見參數表。" },
    {
      term: "多頭、空頭",
      meaning: "每檔各自判斷。最近連續「翻多確認天數」天的收盤都高於牛熊均線是多頭，否則是空頭。",
    },
    { term: "一段空頭", meaning: "從變成空頭那天起，到下一次變回多頭為止。" },
    { term: "持有高點", meaning: "這次持有以來出現過的最高開盤價。" },
    { term: "停利", meaning: "開盤價比持有高點低了一定幅度，就把那一檔全部賣出。" },
    { term: "跌深", meaning: "今天開盤價比過去一年（252 個交易日）的最高收盤價低了多少。" },
    { term: "階", meaning: "跌深分成六階，愈深階數愈高。門檻見參數表。" },
    { term: "一般買進", meaning: "隔固定天數買一次，每次用剩餘現金的固定比例。" },
    { term: "試單", meaning: "空頭時跌到新的一階，另外買的一筆，金額是資產的固定比例。" },
    { term: "停利後封鎖", meaning: "停利後若仍是空頭，就先不做一般買進，直到跌到新的一階或變回多頭。" },
  ],
};

// ───────────────────────── 以下為每日快照的腳本化帳本 ─────────────────────────

/** 30 個決策日（由舊到新）；10-09 國慶補假、10-23 颱風停市皆不在清單內。 */
export const HISTORY_DATES = [
  "2026-10-08", "2026-10-12", "2026-10-13", "2026-10-14", "2026-10-15",
  "2026-10-16", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22",
  "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30",
  "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06",
  "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13",
  "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20",
] as const;

/** 最新決策日：00830 停利出場、00631L 不動作。 */
export const LATEST_DATE = "2026-11-20";
/** 00830 空頭試單第 1 階的決策日。 */
export const PROBE_DATE = "2026-10-14";
/** 00631L 多頭一般買進（受持股上限縮減）的決策日。 */
export const BUY_DATE = "2026-11-09";
/** 這個日期之前的決策日是啟動時回放補齊的（execution_mode = catchup）。 */
const CATCHUP_BEFORE = "2026-10-20";

const OPEN_631 = [
  100.6, 101.2, 101.55, 102.3, 102.05, 102.7, 102.4, 102.95, 103.3, 102.85,
  103.0, 103.4, 103.15, 103.6, 104.1, 103.75, 104.2, 103.9, 104.35, 103.95,
  103.8, 104.5, 105.1, 105.6, 105.9, 105.2, 105.75, 104.95, 105.3, 105.4,
];
const OPEN_830 = [
  22.2, 22.05, 21.7, 21.4, 21.55, 21.7, 21.9,
  ...Array.from({ length: 21 }, (_, n) => round2(22.1 + 0.02 * n)),
  22.48, 20.35,
];

/** 排程中的事件：沒列在這裡的日子兩檔都不動作。 */
const EVENTS: Record<string, "bull-buy" | "probe" | "stop"> = {
  "2026-10-12": "bull-buy",
  "2026-10-14": "probe",
  "2026-10-26": "bull-buy",
  "2026-11-09": "bull-buy",
  "2026-11-20": "stop",
};

const BULL = { peak: 107.44, stopWidth: 0.18, band: 0.14, interval: 12, high: 107.66, lastStop: "2026-03-03" };
const BEAR = {
  peak: 22.6, stopWidth: 0.085, interval: 14, high: 24.6, ma240: 22.85, lastReg: "2026-10-06", lastStop: "2026-08-19",
  thresholds: [0.12, 0.2, 0.28, 0.36, 0.44, 0.55],
  probeFraction: 0.03 * (0.6 / 0.365),
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 固定小數位的千分位數字（價格 2 位）。 */
function num(value: number, digits = 2): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 整數千分位（股數、金額）。 */
function int(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** 比率轉百分比字串。 */
function pct(ratio: number, digits = 1): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

function step(line: string, status: StepStatus, detail = ""): StrategyStep {
  return { line, status, detail };
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** 前 window 個開盤價的平均，當作短均線的示意值。 */
function trailingMean(series: readonly number[], index: number, window: number): number {
  const slice = series.slice(Math.max(0, index - window), index);
  return slice.length ? slice.reduce((sum, value) => sum + value, 0) / slice.length : series[0] - 0.4;
}

function tierOf(depth: number): number {
  return BEAR.thresholds.filter((threshold) => depth >= threshold).length;
}

/** 六階試單的金額（占資產），和策略定義的「試單金額」相同。 */
const PROBE_SHARES = ["4.93%", "6.58%", "8.22%", "10.68%", "13.15%", "16.44%"];

/** 買進說明的開頭：還要等超過一天才寫出日期。 */
function waitUntil(today: string, until: string): string {
  return dayDiff(today, until) <= 1 ? "" : `${until} 起，`;
}

/** 關鍵價位由高到低排列。 */
function byPrice(levels: StrategyLevel[]): StrategyLevel[] {
  return levels.sort((a, b) => b.price - a.price);
}

function skippedLimits(): StrategyStep[] {
  return ["limits.cap", "limits.target", "limits.daily", "limits.min"].map((line) => step(line, "skip"));
}

/** 一個決策日的完整紀錄（快照 + 清單摘要與成交動作）。 */
interface DayRecord {
  date: string;
  snapshot: StrategyMonitor;
  summary: string;
  actions: StrategyHistoryAction[];
}

function buildDays(): DayRecord[] {
  const days: DayRecord[] = [];
  let cash = 880_000;
  let s631 = 1_500;
  let s830 = 1_250;
  let tier830 = 0;
  let lastBuy631 = "2026-09-28";

  HISTORY_DATES.forEach((date, i) => {
    const event = EVENTS[date];
    const o631 = OPEN_631[i];
    const o830 = OPEN_830[i];
    const equity = round2(cash + s631 * o631 + s830 * o830);
    const cashBefore = round2(cash);
    const held830Before = s830;

    // ── 00631L：多頭，每 12 天以上一般買進一次（受單日上限與持股上限縮減）──
    const ma6 = round2(trailingMean(OPEN_631, i, 6));
    const ma45 = round2(95.8 + 0.12 * i);
    const streak = 8 + i;
    const since631 = dayDiff(lastBuy631, date);
    const entryLimit631 = round2(ma6 * (1 + BULL.band));
    let order631: StrategyOrder | null = null;
    const steps631: StrategyStep[] = [
      step("regime.bull", "yes", `連續 ${streak} 天收盤高於 45 日均線 ${num(ma45)}（需 1 天）`),
      step("regime.bear", "skip"),
      step("sell.stop", "no", `開盤 ${num(o631)} 高於停利線 ${num(round2(BULL.peak * (1 - BULL.stopWidth)))}（持有高點 ${num(BULL.peak)} ×（1−18%））`),
      step("sell.trim", "skip", "今天沒有轉空頭"),
      step("buy.sold_today", "no"),
      step("buy.cooldown", "no", "已過停利後冷卻"),
      step("buy.bull", "yes"),
    ];
    let headline631 = `不動作：距上次一般買進 ${since631} 天，還沒滿 12 天。`;
    let limits631 = skippedLimits();
    if (event === "bull-buy") {
      const wanted = Math.floor((0.24 * cash) / o631);
      const byDaily = Math.floor((0.15 * equity) / o631);
      const byCap = Math.max(0, Math.floor((0.6 * equity - s631 * o631) / o631));
      const shares = Math.min(wanted, byDaily, byCap);
      const clippedBy = shares === wanted ? null : shares === byDaily ? "daily" : "cap";
      const amount = round2(shares * o631);
      order631 = { side: "buy", rule: "buy.bull.regular", tag: "buy:bull", tier: 0, shares, price: o631, amount };
      steps631.push(
        step("buy.bull.regular", "yes", `距上次一般買進 ${since631} 天（≥ 12 天），開盤 ${num(o631)} 未高於短均線 ${num(ma6)} ×（1＋14%）＝ ${num(entryLimit631)}`),
        step("buy.bear", "skip"),
      );
      limits631 = [
        step("limits.cap", clippedBy === "cap" ? "yes" : "skip", clippedBy === "cap" ? `買完會超過持股上限 60%，縮減為 ${int(shares)} 股（原本想買 ${int(wanted)} 股）` : ""),
        step("limits.target", "skip"),
        step("limits.daily", clippedBy === "daily" ? "yes" : "skip", clippedBy === "daily" ? `單日單檔最多買資產的 15%，縮減為 ${int(shares)} 股（原本想買 ${int(wanted)} 股）` : ""),
        step("limits.min", "skip"),
      ];
      const limitNote = clippedBy ? `受${clippedBy === "cap" ? "持股上限" : "單日上限"}限制，實買 ${int(shares)} 股。` : "";
      headline631 = `多頭一般買進：距上次一般買進 ${since631} 天（≥ 12 天），開盤 ${num(o631)} 未高於短均線 ${num(ma6)} ×（1＋14%）＝ ${num(entryLimit631)}；用剩餘現金的 24%。${limitNote}`;
      cash = round2(cash - amount);
      s631 += shares;
      lastBuy631 = date;
    } else {
      steps631.push(step("buy.bull.regular", "no", `距上次一般買進 ${since631} 天 < 12 天`), step("buy.bear", "skip"));
    }
    steps631.push(...limits631);

    // ── 00830：空頭；10-14 試單第 1 階，11-20 空頭停利出場 ──
    const ma10 = round2(trailingMean(OPEN_830, i, 10));
    const prevClose = i === 0 ? 22.3 : OPEN_830[i - 1];
    const depth830 = (BEAR.high - o830) / BEAR.high;
    const since830 = dayDiff(BEAR.lastReg, date);
    const stopLine830 = round2(BEAR.peak * (1 - BEAR.stopWidth));
    let order830: StrategyOrder | null = null;
    let headline830 = "";
    const steps830: StrategyStep[] = [
      step("regime.bull", "no", `昨收 ${num(prevClose)} 低於 240 日均線 ${num(BEAR.ma240)}`),
      step("regime.bear", "yes"),
    ];
    let stopped = false;
    let blocked = false;
    if (event === "stop") {
      stopped = true;
      const amount = round2(s830 * o830);
      order830 = { side: "sell", rule: "sell.stop", tag: "stop:bear", tier: 0, shares: s830, price: o830, amount };
      headline830 = `空頭停利出場：開盤 ${num(o830)} 跌破停利線 ${num(stopLine830)}（持有高點 ${num(BEAR.peak)} ×（1−8.5%））。`;
      steps830.push(
        step("sell.stop", "yes", `開盤 ${num(o830)} 低於停利線 ${num(stopLine830)}（持有高點 ${num(BEAR.peak)} ×（1−8.5%））`),
        step("sell.trim", "skip", "今天已停利出場"),
        step("buy.sold_today", "yes", "今天賣過這一檔，不買"),
      );
      cash = round2(cash + amount);
      s830 = 0;
      blocked = true;
    } else if (event === "probe") {
      const wantedValue = BEAR.probeFraction * equity;
      const room = BEAR.probeFraction * equity - held830Before * o830;
      const wanted = Math.floor(wantedValue / o830);
      const shares = Math.max(0, Math.floor(Math.min(wantedValue, room, 0.15 * equity) / o830));
      const amount = round2(shares * o830);
      order830 = { side: "buy", rule: "buy.bear.probe", tag: "ladder:T1", tier: 1, shares, price: o830, amount };
      headline830 = `空頭試單第 1 階：開盤 ${num(o830)} 比近一年最高收盤 ${num(BEAR.high)} 低 ${pct(depth830)}，這段空頭還沒試過第 1 階；買資產的 ${pct(BEAR.probeFraction, 2)}。`;
      steps830.push(
        step("sell.stop", "no", `開盤 ${num(o830)} 高於停利線 ${num(stopLine830)}（持有高點 ${num(BEAR.peak)} ×（1−8.5%））`),
        step("sell.trim", "skip", "今天沒有轉空頭"),
        step("buy.sold_today", "no"),
        step("buy.cooldown", "no", "已過停利後冷卻"),
        step("buy.bull", "skip"),
        step("buy.bear", "yes"),
        step("buy.bear.probe", "yes", `跌深 ${pct(depth830)} 到了第 1 階（≥ 12%），這段空頭還沒試過第 1 階`),
        step("buy.bear.blocked", "skip"),
        step("buy.bear.regular", "skip"),
        step("limits.cap", "skip"),
        step("limits.target", "yes", `買完會超過第 1 階累計目標 ${pct(BEAR.probeFraction, 2)}，縮減為 ${int(shares)} 股（原本想買 ${int(wanted)} 股）`),
        step("limits.daily", "skip"),
        step("limits.min", "skip"),
      );
      cash = round2(cash - amount);
      s830 += shares;
      tier830 = 1;
    } else {
      const priceBlocked = since830 >= BEAR.interval;
      headline830 = priceBlocked
        ? `不動作：開盤 ${num(o830)} 沒有低於短均線 ${num(ma10)}。`
        : `不動作：距上次一般買進 ${since830} 天，還沒滿 14 天。`;
      steps830.push(
        step("sell.stop", "no", `開盤 ${num(o830)} 高於停利線 ${num(stopLine830)}（持有高點 ${num(BEAR.peak)} ×（1−8.5%））`),
        step("sell.trim", "skip", "今天沒有轉空頭"),
        step("buy.sold_today", "no"),
        step("buy.cooldown", "no", "已過停利後冷卻"),
        step("buy.bull", "skip"),
        step("buy.bear", "yes"),
        step("buy.bear.probe", "no", tier830 === 0 ? `跌深 ${pct(depth830)}，還沒到第 1 階（12%）` : `跌深 ${pct(depth830)}，沒有新的一階（已試到第 ${tier830} 階）`),
        step("buy.bear.blocked", "no"),
        step("buy.bear.regular", "no", priceBlocked ? `開盤 ${num(o830)} 沒有低於短均線 ${num(ma10)}` : `距上次一般買進 ${since830} 天 < 14 天`),
        ...skippedLimits(),
      );
    }

    // ── 決策後的狀態表（兩檔 id 相同，供跨股票對齊）──
    const cashAfter = round2(cash);
    const state631: StrategyStateItem[] = [
      { id: "regime", label: "多空", value: "多頭", note: `連續 ${streak} 天收盤高於 45 日均線 ${num(ma45)}` },
      { id: "holding", label: "持股", value: `${int(s631)} 股（${pct((s631 * o631) / equity)}）`, note: "上限 60%" },
      { id: "stop", label: "停利線", value: num(round2(BULL.peak * (1 - BULL.stopWidth))), note: `持有高點 ${num(BULL.peak)} ×（1−18%）` },
      { id: "depth", label: "跌深", value: `${pct((BULL.high - o631) / BULL.high)}（未到第 1 階）`, note: `近一年最高收盤 ${num(BULL.high)}；這段空頭已試到第 0 階` },
      { id: "cooldown", label: "停利後冷卻", value: "無", note: `上次停利 ${BULL.lastStop}` },
      { id: "block", label: "停利後封鎖", value: "無", note: "" },
      { id: "regular", label: "下次一般買進", value: `${addDays(lastBuy631, BULL.interval)} 起`, note: `上次一般買進 ${lastBuy631}，間隔 12 天` },
      { id: "entry", label: "短均線", value: `${num(ma6)}（6 日）`, note: `多頭買價上限 ${num(entryLimit631)}` },
    ];
    const tierText = (depth: number): string => {
      const tier = tierOf(depth);
      return tier === 0 ? "（未到第 1 階）" : `（第 ${tier} 階）`;
    };
    const state830: StrategyStateItem[] = [
      { id: "regime", label: "多空", value: "空頭", note: `昨收 ${num(prevClose)} 低於 240 日均線 ${num(BEAR.ma240)}` },
      { id: "holding", label: "持股", value: `${int(s830)} 股（${pct((s830 * o830) / equity)}）`, note: "上限 14.19%" },
      {
        id: "stop",
        label: "停利線",
        value: stopped ? "—" : num(stopLine830),
        note: stopped ? "已賣出，沒有持股" : `持有高點 ${num(BEAR.peak)} ×（1−8.5%）`,
      },
      { id: "depth", label: "跌深", value: `${pct(depth830)}${tierText(depth830)}`, note: `近一年最高收盤 ${num(BEAR.high)}；這段空頭已試到第 ${tier830} 階` },
      {
        id: "cooldown",
        label: "停利後冷卻",
        value: stopped ? "冷卻中" : "無",
        note: stopped ? `今天停利，${addDays(date, 11)} 起才能買（11 天）` : `上次停利 ${BEAR.lastStop}`,
      },
      { id: "block", label: "停利後封鎖", value: blocked ? "封鎖中" : "無", note: blocked ? "跌到新的一階或變回多頭才解除" : "" },
      {
        id: "regular",
        label: "下次一般買進",
        value: stopped ? `${addDays(date, 11)} 起` : since830 >= BEAR.interval ? "間隔已滿" : `${addDays(BEAR.lastReg, BEAR.interval)} 起`,
        note: stopped ? "受停利後冷卻與封鎖限制" : `上次一般買進 ${BEAR.lastReg}，間隔 14 天`,
      },
      { id: "entry", label: "短均線", value: `${num(ma10)}（10 日）`, note: `空頭買價上限 ${num(ma10)}` },
    ];

    // ── 決策後的關鍵價位（由高到低）──
    const levels631 = byPrice([
      { id: "high", label: "近一年最高收盤", price: BULL.high, note: "跌深從這裡起算" },
      { id: "regime", label: "45 日均線", price: ma45, note: "收盤沒站上就翻空" },
      { id: "entry", label: "一般買進上限", price: entryLimit631, note: `${waitUntil(date, addDays(lastBuy631, BULL.interval))}開盤低於這裡就買` },
      { id: "stop", label: "停利線", price: round2(BULL.peak * (1 - BULL.stopWidth)), note: "開盤跌到這裡就整檔賣出" },
    ]);
    const cooling = stopped ? waitUntil(date, addDays(date, 11)) : "";
    const levels830 = byPrice([
      { id: "high", label: "近一年最高收盤", price: BEAR.high, note: "跌深從這裡起算" },
      { id: "regime", label: "240 日均線", price: BEAR.ma240, note: "收盤連續 4 天站上就翻多" },
      ...(blocked ? [] : [{ id: "entry", label: "一般買進上限", price: ma10, note: `${waitUntil(date, addDays(BEAR.lastReg, BEAR.interval))}開盤低於這裡就買` }]),
      ...(s830 > 0 ? [{ id: "stop", label: "停利線", price: stopLine830, note: "開盤跌到這裡就整檔賣出" }] : []),
      ...BEAR.thresholds.flatMap((threshold, index) =>
        index < tier830
          ? []
          : [{ id: `tier${index + 1}`, label: `第 ${index + 1} 階試單`, price: round2(BEAR.high * (1 - threshold)), note: `${cooling}開盤跌到這裡就買資產的 ${PROBE_SHARES[index]}` }],
      ),
    ]);

    // ── 組合成快照與清單摘要 ──
    const buyAmount = (order631?.amount ?? 0) + (order830?.side === "buy" ? order830.amount : 0);
    const sellAmount = order830?.side === "sell" ? order830.amount : 0;
    const account: StrategyAccount = {
      cash_before: cashBefore,
      equity,
      cash_after: round2(cashBefore - buyAmount + sellAmount),
      holding_value_after: round2(equity - round2(cashBefore - buyAmount + sellAmount)),
    };
    const stocks: StrategyMonitorStock[] = [
      { stock_id: "00631L", status: "evaluated", decision_price: o631, bull: true, headline: headline631, order: order631, path: steps631, state: state631, levels: levels631 },
      { stock_id: "00830", status: "evaluated", decision_price: o830, bull: false, headline: headline830, order: order830, path: steps830, state: state830, levels: levels830 },
    ];
    const catchup = date < CATCHUP_BEFORE;
    days.push({
      date,
      actions: [
        ...(order631 ? [{ stock_id: "00631L", side: order631.side, rule: order631.rule }] : []),
        ...(order830 ? [{ stock_id: "00830", side: order830.side, rule: order830.rule }] : []),
      ],
      summary: [
        order631 ? `00631L 多頭買進 ${int(order631.shares)} 股` : "00631L 不動作",
        order830
          ? order830.side === "sell"
            ? `00830 空頭停利賣出 ${int(order830.shares)} 股`
            : `00830 空頭試單 ${int(order830.shares)} 股`
          : "00830 不動作",
      ].join("；"),
      snapshot: {
        schema_version: 2,
        strategy_version: STRATEGY_VERSION,
        decision_date: date,
        indicator_date: HISTORY_DATES[i - 1] ?? "2026-10-07",
        recorded_at: catchup ? "2026-11-18T03:25:00Z" : `${date}T01:10:0${i % 10}Z`,
        execution_mode: catchup ? "catchup" : "live",
        decision_price_basis: "open",
        account,
        stocks,
      },
    });
  });
  return days;
}

const DAYS = buildDays();

/** 某決策日的快照（深拷貝）；省略日期為最新一天，沒有該日時丟出錯誤（請先用 hasStrategyMonitor 判斷）。 */
export function makeStrategyMonitor(date: string = LATEST_DATE): StrategyMonitor {
  const day = DAYS.find((entry) => entry.date === date);
  if (!day) throw new Error(`fixture 沒有 ${date} 的快照`);
  return structuredClone(day.snapshot);
}

/** 是否有該決策日的快照（mock 路由用來決定回 404）。 */
export function hasStrategyMonitor(date: string): boolean {
  return DAYS.some((entry) => entry.date === date);
}

/** 策略定義的深拷貝。 */
export function makeStrategyDefinition(): StrategyDefinition {
  return structuredClone(strategyDefinitionFixture);
}

/** 30 個決策日的清單項目（新到舊）。 */
function dayEntries(): StrategyHistoryEntry[] {
  return [...DAYS].reverse().map((day) => ({
    decision_date: day.date,
    execution_mode: day.snapshot.execution_mode,
    recorded_at: day.snapshot.recorded_at,
    summary: day.summary,
    idle: day.actions.length === 0,
    actions: structuredClone(day.actions),
  }));
}

/** 組出清單回應：entries 只取最新 limit 筆（省略為全部），total 與日期範圍依全部項目計算。 */
function historyResponse(
  all: StrategyHistoryEntry[],
  progress: { lastProcessed: string; latestMarket: string },
  limit?: number,
): StrategyMonitorHistory {
  return {
    entries: limit ? all.slice(0, limit) : all,
    total: all.length,
    oldest_date: all.length ? all[all.length - 1].decision_date : "",
    newest_date: all.length ? all[0].decision_date : "",
    last_processed_date: progress.lastProcessed,
    latest_market_date: progress.latestMarket,
  };
}

/** 決策日清單（新到舊），已處理到最新一天、行情也到最新一天；limit 只取最新 N 筆。 */
export function makeStrategyMonitorHistory(limit?: number): StrategyMonitorHistory {
  return historyResponse(dayEntries(), { lastProcessed: LATEST_DATE, latestMarket: LATEST_DATE }, limit);
}

/** 完整跑過歷史之後的長清單：30 個真實決策日之前再補上較舊的不動作日，總共 total 筆（預設約 7 年）。 */
export function makeLongStrategyMonitorHistory(total = 1800, limit?: number): StrategyMonitorHistory {
  const entries = dayEntries();
  const cursor = new Date(`${HISTORY_DATES[0]}T00:00:00Z`);
  while (entries.length < total) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    const weekday = cursor.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const date = cursor.toISOString().slice(0, 10);
    entries.push({
      decision_date: date,
      execution_mode: "catchup",
      recorded_at: "2026-11-18T03:25:00Z",
      summary: "00631L 不動作；00830 不動作",
      idle: true,
      actions: [],
    });
  }
  return historyResponse(entries, { lastProcessed: LATEST_DATE, latestMarket: LATEST_DATE }, limit);
}

/** 回放中的決策日清單：只處理到 cutoff（含），行情已到最新一天；limit 只取最新 N 筆。 */
export function makeReplayHistory(cutoff = "2026-10-30", limit?: number): StrategyMonitorHistory {
  const entries = dayEntries().filter((entry) => entry.decision_date <= cutoff);
  return historyResponse(entries, { lastProcessed: entries[0].decision_date, latestMarket: LATEST_DATE }, limit);
}

/** 一個還沒處理任何交易日的清單（回放剛開始）。 */
export function makeEmptyReplayHistory(): StrategyMonitorHistory {
  return historyResponse([], { lastProcessed: "", latestMarket: LATEST_DATE });
}

/** 00830 當天沒有行情（status = unavailable）的最新快照。 */
export function makeUnavailableStockMonitor(): StrategyMonitor {
  const snapshot = makeStrategyMonitor();
  const stock = snapshot.stocks[1];
  stock.status = "unavailable";
  stock.decision_price = null;
  stock.headline = "不動作：今天沒有 00830 的開盤行情。";
  stock.order = null;
  stock.path = [];
  stock.state = [];
  stock.levels = [];
  snapshot.account.cash_after = snapshot.account.cash_before;
  snapshot.account.holding_value_after = round2(snapshot.account.equity - snapshot.account.cash_after);
  return snapshot;
}
