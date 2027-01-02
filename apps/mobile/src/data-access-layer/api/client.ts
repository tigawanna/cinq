import { getAuthToken } from "@/data-access-layer/auth/auth-api";
import { clientEnv, hasCinqServer } from "@/lib/env/client-env";
import { t } from "@/locales/text";
import { ApiError, apiErrorFromResponse } from "./errors";

export { ApiError, isApiError } from "./errors";

type QueryValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions {
  /** Query parameters; null/undefined/"" values are dropped. */
  params?: Record<string, QueryValue>;
  signal?: AbortSignal;
  /** Skip the Authorization header even when signed in. */
  anonymous?: boolean;
}

const API_BASE_URL = (clientEnv.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export function buildApiUrl(path: string, params?: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}${query ? `?${query}` : ""}`;
}

interface SendOptions {
  method: "GET" | "POST" | "PUT" | "DELETE";
  token: string | null;
  body?: unknown;
  signal?: AbortSignal;
}

async function send(url: string, { method, token, body, signal }: SendOptions) {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  try {
    return await fetch(url, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    // Let aborts propagate untouched so TanStack Query treats them as cancellations.
    if (signal?.aborted) throw error;
    throw new ApiError({
      status: 0,
      code: "network_error",
      message: error instanceof Error ? error.message : t("errors.networkRequestFailed"),
    });
  }
}

/**
 * Calls the Cinq API and reads its JSON answer.
 *
 * - Attaches `Authorization: Bearer <Firebase ID token>` when a user is signed
 *   in (signed-out requests still work; the API gives them a lower rate limit).
 * - On 401 with a token, refreshes the token once (`getIdToken(true)`) and
 *   retries. An expired cached token is the usual cause.
 * - Any other non-2xx becomes a typed {@link ApiError} (code, status, retryAfter).
 */
async function request<T>(
  method: SendOptions["method"],
  path: string,
  options: ApiRequestOptions & { body?: unknown },
): Promise<T> {
  if (!hasCinqServer) {
    // Not status 0: that would be retried.
    throw new ApiError({ status: 501, code: "no_server", message: t("errors.noServer") });
  }
  const url = buildApiUrl(path, options.params);
  const { body, signal } = options;
  let token = options.anonymous ? null : await getAuthToken();
  let response = await send(url, { method, token, body, signal });

  if (response.status === 401 && token) {
    token = await getAuthToken(true);
    response = await send(url, { method, token, body, signal });
  }

  if (!response.ok) throw await apiErrorFromResponse(response);
  if (response.status === 204) return undefined as T;

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError({
      status: response.status,
      code: "invalid_response",
      message: t("errors.invalidJson"),
    });
  }
}

export const apiGet = <T>(path: string, options: ApiRequestOptions = {}) =>
  request<T>("GET", path, options);

export const apiDelete = <T>(path: string, options: ApiRequestOptions = {}) =>
  request<T>("DELETE", path, options);

export const apiPut = <T>(path: string, options: ApiRequestOptions & { body?: unknown } = {}) =>
  request<T>("PUT", path, options);

export const apiPost = <T>(path: string, body?: unknown, options: ApiRequestOptions = {}) =>
  request<T>("POST", path, { ...options, body });
