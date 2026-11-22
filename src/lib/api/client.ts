/**
 * 集中式 API client。
 *
 * 後端 base URL 由 NEXT_PUBLIC_BACKEND_URL 提供（含協定的完整 origin），
 * 解決舊版把 `https://` 硬寫死、連不上本機 http://localhost:8080 的問題。
 *
 * 後端 CORS 設為 `*`，故瀏覽器可直接 client-side 連線，不需 proxy。
 */

/** 取得正規化後（去掉結尾斜線）的後端 base URL；未設定時丟出明確錯誤。 */
export function getBackendBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!raw || raw.trim() === "") {
    throw new ApiError(
      "未設定 NEXT_PUBLIC_BACKEND_URL，無法連線後端。請參考 .env.example 設定後端 origin。",
    );
  }
  return raw.trim().replace(/\/+$/, "");
}

/** API 呼叫錯誤；附帶 HTTP 狀態碼與後端錯誤代碼（若有）。 */
export class ApiError extends Error {
  readonly status?: number;
  /** 後端錯誤 body `{"error": "..."}` 的代碼，例如 strategy_monitor_unavailable；沒有時為 undefined。 */
  readonly code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** 讀取非 2xx 回應 body 的 `error` 代碼；body 不是 JSON 或沒有該欄位時回傳 undefined。 */
async function readErrorCode(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "error" in body) {
      const code = (body as { error: unknown }).error;
      return typeof code === "string" ? code : undefined;
    }
  } catch {
    // 非 JSON 回應（例如 proxy 的錯誤頁）沒有錯誤代碼。
  }
  return undefined;
}

/**
 * 對後端發出 GET 並回傳解析後的 JSON。
 * @param path 以 `/` 開頭的 API 路徑，例如 `/api/get_unrealized_gains_losses`
 */
export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const url = `${getBackendBaseUrl()}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (cause) {
    throw new ApiError(
      `無法連線後端（${url}）：${cause instanceof Error ? cause.message : "未知錯誤"}`,
    );
  }

  if (!response.ok) {
    throw new ApiError(
      `後端回應 ${response.status}（${path}）`,
      response.status,
      await readErrorCode(response),
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(`後端回應非合法 JSON（${path}）`, response.status);
  }
}
