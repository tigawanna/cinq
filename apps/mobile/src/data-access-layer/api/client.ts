import { getAuthToken } from "@/data-access-layer/auth/auth-api";
import { clientEnv } from "@/lib/env/client-env";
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

const API_BASE_URL = clientEnv.EXPO_PUBLIC_API_URL.replace(/\/+$/, "");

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

async function send(url: string, token: string | null, signal?: AbortSignal) {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(url, { method: "GET", headers, signal });
  } catch (error) {
    // Let aborts propagate untouched so TanStack Query treats them as cancellations.
    if (signal?.aborted) throw error;
    throw new ApiError({
      status: 0,
      code: "network_error",
      message: error instanceof Error ? error.message : "Network request failed",
    });
  }
}

/**
 * GETs a JSON resource from the Cinq API.
 *
 * - Attaches `Authorization: Bearer <Firebase ID token>` when a user is signed
 *   in (signed-out requests still work; the API gives them a lower rate limit).
 * - On 401 with a token, refreshes the token once (`getIdToken(true)`) and
 *   retries. An expired cached token is the usual cause.
 * - Any other non-2xx becomes a typed {@link ApiError} (code, status, retryAfter).
 */
export async function apiGet<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const url = buildApiUrl(path, options.params);
  let token = options.anonymous ? null : await getAuthToken();
  let response = await send(url, token, options.signal);

  if (response.status === 401 && token) {
    token = await getAuthToken(true);
    response = await send(url, token, options.signal);
  }

  if (!response.ok) throw await apiErrorFromResponse(response);

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError({
      status: response.status,
      code: "invalid_response",
      message: "The API returned a response that isn't valid JSON",
    });
  }
}
