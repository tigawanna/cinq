import { ApiError } from "../../lib/errors";

export const TMDB_BASE = "https://api.themoviedb.org/3";

export type TmdbParams = Record<string, string | undefined>;

/** v4 read-access tokens are JWTs; v3 api keys are 32 hex chars. */
export function isV4Token(key: string): boolean {
  return key.startsWith("eyJ");
}

/** Reads the key per request so `wrangler secret put` rotates it with no deploy. */
export function requireTmdbKey(env: { TMDB_API_KEY?: string }): string {
  const key = env.TMDB_API_KEY?.trim();
  if (!key) {
    throw new ApiError(503, "tmdb_not_configured", "TMDB is not configured on the server");
  }
  return key;
}

/** Build the outbound URL + headers. The key never leaves this function except to TMDB. */
export function buildTmdbRequest(apiKey: string, path: string, params: TmdbParams = {}) {
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") url.searchParams.set(k, v);
  }
  const headers: Record<string, string> = { accept: "application/json" };
  if (isV4Token(apiKey)) headers.authorization = `Bearer ${apiKey}`;
  else url.searchParams.set("api_key", apiKey);
  return { url, headers };
}

export async function tmdbFetch<T>(apiKey: string, path: string, params?: TmdbParams): Promise<T> {
  const { url, headers } = buildTmdbRequest(apiKey, path, params);
  let response: Response;
  try {
    response = await fetch(url, { headers });
  } catch {
    // Never surface the underlying error: it can contain the URL (and so the key).
    throw new ApiError(502, "upstream_error", "TMDB is unreachable");
  }
  if (response.status === 404) {
    throw new ApiError(404, "not_found", "Not found on TMDB");
  }
  if (!response.ok) {
    throw new ApiError(502, "upstream_error", `TMDB request failed with status ${response.status}`);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(502, "upstream_error", "TMDB returned an invalid response");
  }
}
