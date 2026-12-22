/** 各資料請求共用的更新節奏與失敗重試規則。 */

import type { SWRConfiguration } from "swr";

import { ApiError } from "@/lib/api/client";

/** 行情與持股：每分鐘更新一次。 */
export const LIVE_INTERVAL = 60_000;
/** 績效與歷史股價：資料量大、一天才變一次，每五分鐘確認即可。 */
export const HISTORY_INTERVAL = 300_000;

const FIRST_RETRY = 5_000;
const LONGEST_RETRY = 60_000;

/** 第幾次重試（從 1 起算）要等多久：5、10、20、40 秒，之後固定一分鐘。 */
export function retryDelay(attempt: number): number {
  return Math.min(FIRST_RETRY * 2 ** Math.max(0, attempt - 1), LONGEST_RETRY);
}

/** 4xx 代表請求本身有問題（例如那天沒有紀錄），重試也不會變；連不上與 5xx 才值得重試。 */
export function shouldRetry(error: unknown): boolean {
  const status = error instanceof ApiError ? error.status : undefined;
  return status === undefined || status >= 500;
}

/**
 * 全站的 SWR 設定。SWR 在快取裡有錯誤時會停掉定時更新，
 * 所以必須自動重試：後端重啟或回放中的短暫失敗，不需要使用者重新整理就會恢復。
 */
export const SWR_CONFIG: SWRConfiguration = {
  revalidateOnFocus: true,
  shouldRetryOnError: shouldRetry,
  onErrorRetry: (_error, _key, _config, revalidate, options) => {
    setTimeout(() => void revalidate(options), retryDelay(options.retryCount));
  },
};
