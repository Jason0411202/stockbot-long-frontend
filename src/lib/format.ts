/** 顯示用的數值格式化工具。負號一律用「−」（U+2212），寬度和「+」一致，直欄才對得齊。 */

const MINUS = "−";

const TWD = new Intl.NumberFormat("zh-TW", {
  style: "currency",
  currency: "TWD",
  maximumFractionDigits: 0,
});

const INTEGER = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });

const NUMBER_2DP = new Intl.NumberFormat("zh-TW", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 把 Intl 輸出的連字號負號換成數學負號；四捨五入後為零的負數不留負號。 */
function withMinus(text: string): string {
  if (!text.startsWith("-")) return text;
  return /[1-9]/.test(text) ? MINUS + text.slice(1) : text.slice(1);
}

/** 將任意值轉為有限數字；無法解析時回傳 null。
 * 注意：明確排除 null/undefined/空字串，避免 JS 把它們強制轉成 0。 */
export function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** 將金額乘上顯示倍率；任一輸入無效或結果溢位時回傳 null。 */
export function scaleAmount(value: unknown, scale = 1): number | null {
  const amount = toFiniteNumber(value);
  const multiplier = toFiniteNumber(scale);
  if (amount === null || multiplier === null || multiplier <= 0) return null;
  const scaled = amount * multiplier;
  return Number.isFinite(scaled) ? scaled : null;
}

/** 金額（帶 $，無小數；用在句子與委託）；非數字回傳 "—"。 */
export function formatCurrency(value: unknown, scale = 1): string {
  const n = scaleAmount(value, scale);
  return n === null ? "—" : withMinus(TWD.format(n));
}

/** 金額（不帶貨幣符號，無小數；用在表格與大數字）；非數字回傳 "—"。 */
export function formatAmount(value: unknown, scale = 1): string {
  const n = scaleAmount(value, scale);
  return n === null ? "—" : withMinus(INTEGER.format(n));
}

/** 帶正負號的金額（+971,867 / −4,799）；零不帶號，非數字回傳 "—"。 */
export function formatSignedAmount(value: unknown, scale = 1): string {
  const n = scaleAmount(value, scale);
  if (n === null) return "—";
  return signed(n, INTEGER.format(n));
}

/** 以萬、億為單位的精簡金額（1071867 → "107.2 萬"），用於圖表座標與標籤；非數字回傳 "—"。 */
export function formatCompactAmount(value: unknown, scale = 1): string {
  const n = scaleAmount(value, scale);
  if (n === null) return "—";
  const size = Math.abs(n);
  if (size >= 1e8) return `${compact(n / 1e8)} 億`;
  // 99,995,000 以上四捨五入會變成「10,000 萬」，直接進位成 1 億。
  if (size >= 9.9995e7) return `${n < 0 ? MINUS : ""}1 億`;
  if (size >= 1e4) return `${compact(n / 1e4)} 萬`;
  return withMinus(INTEGER.format(n));
}

/** 精簡單位前的數字：100 以上取整數或一位小數，其餘最多兩位，去掉尾端的零。 */
function compact(n: number): string {
  const digits = Math.abs(n) >= 1000 ? 0 : Math.abs(n) >= 10 ? 1 : 2;
  return withMinus(new Intl.NumberFormat("zh-TW", { maximumFractionDigits: digits }).format(n));
}

/** 一般數字（預設 2 位小數）；非數字回傳 "—"。 */
export function formatNumber(value: unknown, fractionDigits = 2): string {
  const n = toFiniteNumber(value);
  if (n === null) return "—";
  if (fractionDigits === 2) return withMinus(NUMBER_2DP.format(n));
  return withMinus(
    new Intl.NumberFormat("zh-TW", {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(n),
  );
}

/** 替已格式化的數字補上正負號；顯示出來是零時不帶號。 */
function signed(n: number, text: string): string {
  if (!/[1-9]/.test(text)) return withMinus(text);
  return n > 0 ? `+${text}` : withMinus(text);
}

/** 帶正負號的百分比（已是百分比數值，例如 12.3 → "+12.30%"）；非數字回傳 "—"。 */
export function formatPercent(value: unknown, fractionDigits = 2): string {
  const n = toFiniteNumber(value);
  if (n === null) return "—";
  return `${signed(n, new Intl.NumberFormat("zh-TW", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(n))}%`;
}

/** 不強制正號的百分比（例如占比 73.4 → "73.4%"）；非數字回傳 "—"。 */
export function formatPercentPlain(value: unknown, fractionDigits = 1): string {
  const n = toFiniteNumber(value);
  if (n === null) return "—";
  return `${formatNumber(n, fractionDigits)}%`;
}

/** 本金倍數（例如 10.7187 → "10.72 倍"）；非數字回傳 "—"。 */
export function formatMultiple(value: unknown): string {
  const n = toFiniteNumber(value);
  return n === null ? "—" : `${withMinus(NUMBER_2DP.format(n))} 倍`;
}

/**
 * 比率轉百分比（後端以小數承載：0.047 → "4.70%"、-0.227 → "−22.70%"）；非數字回傳 "—"。
 * @param withSign 為 true 時正值加上 "+"（用於報酬類，負值本就帶負號）。
 */
export function formatRatioPercent(value: unknown, withSign = false): string {
  const n = toFiniteNumber(value);
  if (n === null) return "—";
  return withSign ? formatPercent(n * 100) : formatPercentPlain(n * 100, 2);
}

/** 損益方向：用於語意色（profit / loss / neutral）。 */
export type Trend = "profit" | "loss" | "neutral";

export function trendOf(value: unknown): Trend {
  const n = toFiniteNumber(value);
  if (n === null || n === 0) return "neutral";
  return n > 0 ? "profit" : "loss";
}

/** 股數可能含零股換算的小數；不可四捨五入成 0。 */
export function formatShares(value: unknown): string {
  const n = toFiniteNumber(value);
  return n === null
    ? "—"
    : withMinus(new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 8 }).format(n));
}
