// 本機 mock 後端：沒有真實後端時，以 e2e 的假資料提供前端各頁所需的全部 API。
//
// 用法（Node 22.6+；Node 24 預設即支援 TypeScript 檔）：
//   npm run mock:backend                          # 預設 http://localhost:8787
//   NEXT_PUBLIC_BACKEND_URL=http://localhost:8787 npm run dev
//
// 情境：MOCK_STATE=unavailable 讓策略監控回 503（尚無決策）；MOCK_STATE=replay 模擬回放中（只處理到 2026-10-30）；
// MOCK_STATE=long 讓決策日清單有 1,800 筆（完整跑過歷史後的規模），確認日期下拉與 limit 輪詢。
import { createServer } from "node:http";

import { respond } from "../e2e/mock-backend.ts";

const port = Number(process.env.MOCK_PORT ?? 8787);
const state = process.env.MOCK_STATE ?? "ok";

createServer((request, response) => {
  const { status = 200, json } = respond(request.url ?? "/", state);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  });
  response.end(JSON.stringify(json));
}).listen(port, () => {
  console.log(`mock 後端已啟動：http://localhost:${port}（情境 ${state}）`);
});
