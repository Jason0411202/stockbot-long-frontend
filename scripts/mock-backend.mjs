// scripts/mock-backend.mjs 本機 mock 後端：沒有真實後端時，以 e2e/strategy-fixture.ts 的契約資料提供前端各頁所需的 API。
//
// 用法（Node 22.6+；Node 24 預設即支援 TypeScript 檔）：
//   npm run mock:backend                          # 預設 http://localhost:8787
//   NEXT_PUBLIC_BACKEND_URL=http://localhost:8787 npm run dev
//
// 情境：MOCK_STATE=unavailable 讓策略監控回 503（尚無決策）；MOCK_STATE=replay 模擬回放中（只處理到 2026-10-30）；
// MOCK_STATE=long 讓決策日清單有 1,800 筆（完整跑過歷史後的規模），確認日期下拉與 limit 輪詢。
import { createServer } from "node:http";

import {
  LATEST_DATE,
  hasStrategyMonitor,
  historyNotFoundBody,
  makeEmptyReplayHistory,
  makeLongStrategyMonitorHistory,
  makeReplayHistory,
  makeStrategyDefinition,
  makeStrategyMonitor,
  makeStrategyMonitorHistory,
  monitorUnavailableBody,
  performanceSummaryFixture,
} from "../e2e/strategy-fixture.ts";

const port = Number(process.env.MOCK_PORT ?? 8787);
const state = process.env.MOCK_STATE ?? "ok";
const REPLAY_CUTOFF = "2026-10-30";

/** 回測區塊（含後端已退役但仍會輸出的欄位，確認前端忽略它們）。 */
const backtest = {
  span_start: "2019-04-15",
  span_end: LATEST_DATE,
  years: 7.6,
  total_in: 100000,
  strategy: { final_equity: 1074580, multiple: 10.75, mwr: 0.3263, max_drawdown: -0.406, calmar: 0.8, sortino: null, avg_exposure: 0.62 },
  buy_hold: { final_equity: 1540000, multiple: 15.4, mwr: 0.4, max_drawdown: -0.74, calmar: 0.54, sortino: null, avg_exposure: 0.99 },
  buys: 142,
  sells: 31,
  trail_sells: 24,
  profit_sells: 0,
  skipped: 0,
  final_cash: 456936,
  equity_curve: [],
  walk_forward: { n_windows: 0, window_months: 0, step_months: 0, overall_pass: false },
};

/** 每日績效點：回測全期有值，模擬帳本欄位從後半段才有。 */
function performanceHistory() {
  const points = [];
  for (let i = 0; i < 90; i += 1) {
    const date = new Date(Date.UTC(2026, 6, 1) + i * 86_400_000).toISOString().slice(0, 10);
    const strat = 100000 * (1 + (i / 90) * 9.7 + Math.sin(i / 6) * 0.15);
    const bh = 100000 * (1 + (i / 90) * 14 + Math.sin(i / 5) * 0.4);
    const live = i >= 45;
    const total = strat * 1.0;
    points.push({
      date,
      invested: 100000,
      strat_equity: strat,
      bh_equity: bh,
      strat_multiple: strat / 100000,
      bh_multiple: bh / 100000,
      strat_return_rate: (strat / 100000 - 1) * 100,
      bh_return_rate: (bh / 100000 - 1) * 100,
      strat_drawdown: -Math.abs(Math.sin(i / 9)) * 12,
      bh_drawdown: -Math.abs(Math.sin(i / 7)) * 25,
      strat_cagr: 32 + Math.sin(i / 8) * 4,
      cash: live ? total * 0.43 : null,
      holding_value: live ? total * 0.57 : null,
      total_equity: live ? total : null,
      holding_ratio: live ? 57 : null,
      cash_ratio: live ? 43 : null,
      total_pnl: live ? total - 100000 : null,
      total_return_rate: live ? (total / 100000 - 1) * 100 : null,
      multiple: live ? total / 100000 : null,
      realized_pnl: live ? 0 : null,
      unrealized_pnl: live ? total - 100000 : null,
      cagr: live ? 30 : null,
      max_drawdown: live ? -9 : null,
    });
  }
  return points;
}

const unrealized = [
  { price_date: LATEST_DATE, price_basis: "opening_fill", transaction_date: "2026-11-09", stock_id: "00631L", stock_name: "元大台灣50正2", transaction_price: 103.8, investment_cost: 128504.4, shares: 1238, todayClosePrice: 105.4, now_value: 130485.2, predict_profit_loss: 1980.8, predict_profit_rate: 1.54 },
  { price_date: LATEST_DATE, price_basis: "opening_fill", transaction_date: "2026-10-26", stock_id: "00631L", stock_name: "元大台灣50正2", transaction_price: 103.0, investment_cost: 159856, shares: 1552, todayClosePrice: 105.4, now_value: 163580.8, predict_profit_loss: 3724.8, predict_profit_rate: 2.33 },
];
const realized = [
  { buy_date: "2026-10-14", sell_date: LATEST_DATE, stock_id: "00830", stock_name: "國泰費城半導體", purchase_price: 21.4, sell_price: 20.35, investment_cost: 52358, revenue: 49796.45, profit_loss: -2561.55, profit_rate: -4.89, shares: 2447 },
];
const statistics = [
  { stock_id: "00631L", stock_name: "元大台灣50正2", today_price: 105.4, lower_point_days: 12, upper_point_days: 3 },
  { stock_id: "00830", stock_name: "國泰費城半導體", today_price: 20.35, lower_point_days: 1, upper_point_days: 25 },
];
const stockHistory = Array.from({ length: 120 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 6, 1) + i * 86_400_000).toISOString().slice(0, 10),
  price: Math.round((98 + i * 0.07 + Math.sin(i / 7) * 3) * 100) / 100,
}));

/** 依路徑與情境回傳 [狀態碼, body]；沒有的路徑回 404。 */
function route(url) {
  const { pathname, searchParams } = new URL(url, "http://mock");
  switch (pathname) {
    case "/api/get_strategy_definition":
      return [200, makeStrategyDefinition()];
    case "/api/get_strategy_monitor_history": {
      // ?limit=N 只回最新 N 筆（total 仍是全部筆數）；省略則回全部。
      const limit = Number(searchParams.get("limit")) || undefined;
      if (state === "unavailable") return [200, makeEmptyReplayHistory()];
      if (state === "replay") return [200, makeReplayHistory(REPLAY_CUTOFF, limit)];
      return [200, state === "long" ? makeLongStrategyMonitorHistory(1800, limit) : makeStrategyMonitorHistory(limit)];
    }
    case "/api/get_strategy_monitor": {
      if (state === "unavailable") return [503, monitorUnavailableBody];
      const date = searchParams.get("date") ?? (state === "replay" ? REPLAY_CUTOFF : LATEST_DATE);
      return hasStrategyMonitor(date) ? [200, makeStrategyMonitor(date)] : [404, historyNotFoundBody];
    }
    case "/api/get_performance_summary":
      return [200, { ...performanceSummaryFixture, valuation_date: LATEST_DATE, valuation_basis: "opening_fill", backtest }];
    case "/api/get_performance_history":
      return [200, performanceHistory()];
    case "/api/get_unrealized_gains_losses":
      return [200, unrealized];
    case "/api/get_realized_gains_losses":
      return [200, realized];
    case "/api/get_stock_statistic_data":
      return [200, statistics];
    case "/api/get_stock_history_data":
      return [200, stockHistory];
    default:
      return [404, { error: "not_found" }];
  }
}

createServer((request, response) => {
  const [status, body] = route(request.url ?? "/");
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  });
  response.end(JSON.stringify(body));
}).listen(port, () => {
  console.log(`mock 後端已啟動：http://localhost:${port}（情境 ${state}）`);
});
