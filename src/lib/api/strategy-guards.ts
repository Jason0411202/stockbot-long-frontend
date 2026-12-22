/**
 * 策略監控 API 的契約檢查：逐欄核對後端輸出是否具備前端會讀的欄位與型別（含路徑式的問題說明）。
 * 檢查以對映型別對著 strategy-types.ts 的介面撰寫：介面新增或移除欄位而這裡沒跟著改，編譯就會失敗。
 * 目前供契約測試與本機核對使用，頁面執行時不呼叫（執行時的版本檢查見 strategy-monitor.ts）。
 */

import type {
  StrategyAccount,
  StrategyDefinition,
  StrategyGlossaryEntry,
  StrategyHistoryAction,
  StrategyHistoryEntry,
  StrategyLevel,
  StrategyLine,
  StrategyMonitor,
  StrategyMonitorHistory,
  StrategyMonitorStock,
  StrategyOrder,
  StrategyParam,
  StrategyShared,
  StrategyStateItem,
  StrategyStep,
} from "./strategy-types";

/** 一項檢查：把發現的問題（欄位路徑加說明）累積進 problems。 */
type Check = (value: unknown, path: string, problems: string[], strict: boolean) => void;

/** 描述實際收到的值，用於問題說明。 */
function describe(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

const string: Check = (value, path, problems) => {
  if (typeof value !== "string") problems.push(`${path}：預期 string，實際 ${describe(value)}`);
};

const number: Check = (value, path, problems) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    problems.push(`${path}：預期有限數字，實際 ${describe(value)}`);
  }
};

const boolean: Check = (value, path, problems) => {
  if (typeof value !== "boolean") problems.push(`${path}：預期 boolean，實際 ${describe(value)}`);
};

/** 字串列舉：只接受 allowed 內的值。 */
const oneOf =
  (...allowed: string[]): Check =>
  (value, path, problems) => {
    if (typeof value !== "string" || !allowed.includes(value)) {
      problems.push(`${path}：預期 ${allowed.join("／")}，實際 ${JSON.stringify(value)}`);
    }
  };

/** YYYY-MM-DD 日期字串（頁面以字串大小比較日期，格式不對會排序錯誤）。 */
const date: Check = (value, path, problems) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    problems.push(`${path}：預期 YYYY-MM-DD，實際 ${JSON.stringify(value)}`);
  }
};

/** 日期字串，或尚無資料時的空字串。 */
const dateOrEmpty: Check = (value, path, problems, strict) => {
  if (value !== "") date(value, path, problems, strict);
};

/** 可被 Date 解析的時間字串。 */
const timestamp: Check = (value, path, problems) => {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    problems.push(`${path}：預期可解析的時間字串，實際 ${JSON.stringify(value)}`);
  }
};

const nullable =
  (check: Check): Check =>
  (value, path, problems, strict) => {
    if (value !== null) check(value, path, problems, strict);
  };

const optional =
  (check: Check): Check =>
  (value, path, problems, strict) => {
    if (value !== undefined) check(value, path, problems, strict);
  };

const array =
  (item: Check): Check =>
  (value, path, problems, strict) => {
    if (!Array.isArray(value)) {
      problems.push(`${path}：預期 array，實際 ${describe(value)}`);
      return;
    }
    value.forEach((entry, index) => item(entry, `${path}[${index}]`, problems, strict));
  };

/** 物件檢查：shape 必須列出型別 T 的每個欄位（對映型別保證）；strict 時再回報型別沒宣告的多餘欄位。 */
function object<T>(shape: { [K in keyof T]-?: Check }): Check {
  const keys = Object.keys(shape);
  return (value, path, problems, strict) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      problems.push(`${path}：預期 object，實際 ${describe(value)}`);
      return;
    }
    const record = value as Record<string, unknown>;
    for (const key of keys) {
      (shape as Record<string, Check>)[key](record[key], `${path}.${key}`, problems, strict);
    }
    if (strict) {
      for (const key of Object.keys(record)) {
        if (!keys.includes(key)) problems.push(`${path}.${key}：型別沒有宣告的欄位`);
      }
    }
  };
}

const line = object<StrategyLine>({ depth: number, id: string, text: string });
const param = object<StrategyParam>({ id: string, label: string, values: array(string), note: optional(string) });
const shared = object<StrategyShared>({ label: string, value: string });
const glossary = object<StrategyGlossaryEntry>({ term: string, meaning: string });
const definition = object<StrategyDefinition>({
  strategy_version: string,
  name: string,
  intro: array(string),
  lines: array(line),
  stocks: array(string),
  params: array(param),
  shared: array(shared),
  glossary: array(glossary),
});

const step = object<StrategyStep>({ line: string, status: oneOf("yes", "no", "skip"), detail: string });
const order = object<StrategyOrder>({
  side: oneOf("buy", "sell"),
  rule: string,
  tag: string,
  tier: number,
  shares: number,
  price: number,
  amount: number,
});
const stateItem = object<StrategyStateItem>({ id: string, label: string, value: string, note: string });
const level = object<StrategyLevel>({ id: string, label: string, price: number, note: string });
const stock = object<StrategyMonitorStock>({
  stock_id: string,
  status: oneOf("evaluated", "unavailable"),
  decision_price: nullable(number),
  bull: boolean,
  headline: string,
  order: nullable(order),
  path: array(step),
  state: array(stateItem),
  levels: optional(array(level)),
});
const account = object<StrategyAccount>({
  cash_before: number,
  equity: number,
  cash_after: number,
  holding_value_after: number,
});
const monitor = object<StrategyMonitor>({
  schema_version: number,
  strategy_version: string,
  decision_date: date,
  indicator_date: date,
  recorded_at: timestamp,
  execution_mode: oneOf("live", "catchup"),
  decision_price_basis: string,
  account,
  stocks: array(stock),
});

const action = object<StrategyHistoryAction>({ stock_id: string, side: oneOf("buy", "sell"), rule: string });
const entry = object<StrategyHistoryEntry>({
  decision_date: date,
  execution_mode: oneOf("live", "catchup"),
  recorded_at: timestamp,
  summary: string,
  idle: boolean,
  actions: array(action),
});
const history = object<StrategyMonitorHistory>({
  entries: array(entry),
  total: number,
  oldest_date: dateOrEmpty,
  newest_date: dateOrEmpty,
  last_processed_date: dateOrEmpty,
  latest_market_date: dateOrEmpty,
});

/** 執行檢查並回傳問題清單（空陣列代表符合）。 */
function run(check: Check, value: unknown, root: string, strict: boolean): string[] {
  const problems: string[] = [];
  check(value, root, problems, strict);
  return problems;
}

/** 核對 GET /api/get_strategy_definition 的回應；strict 時多餘欄位也算問題。 */
export function validateStrategyDefinition(value: unknown, strict = false): string[] {
  return run(definition, value, "definition", strict);
}

/** 核對 GET /api/get_strategy_monitor 的回應；strict 時多餘欄位也算問題。 */
export function validateStrategyMonitor(value: unknown, strict = false): string[] {
  return run(monitor, value, "monitor", strict);
}

/** 核對 GET /api/get_strategy_monitor_history 的回應；strict 時多餘欄位也算問題。 */
export function validateStrategyMonitorHistory(value: unknown, strict = false): string[] {
  return run(history, value, "history", strict);
}

/** 型別守衛：符合策略定義契約。 */
export function isStrategyDefinition(value: unknown): value is StrategyDefinition {
  return validateStrategyDefinition(value).length === 0;
}

/** 型別守衛：符合決策快照契約。 */
export function isStrategyMonitor(value: unknown): value is StrategyMonitor {
  return validateStrategyMonitor(value).length === 0;
}

/** 型別守衛：符合決策日清單契約。 */
export function isStrategyMonitorHistory(value: unknown): value is StrategyMonitorHistory {
  return validateStrategyMonitorHistory(value).length === 0;
}
