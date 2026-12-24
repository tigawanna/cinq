import { createTmdbClient, TmdbError, type TmdbApi } from "@cinq/tmdb";
import { apiGet } from "@/data-access-layer/api/client";
import { ApiError } from "@/data-access-layer/api/errors";
import { dataSourceReady, useDataSource } from "@/store/data-source-store";

/** The phone talks to TMDB directly, with the user's own key. */
const deviceTmdb = createTmdbClient({ apiKey: () => useDataSource.getState().tmdbKey });

/** The same operations, answered by the Cinq API. */
const serverTmdb: TmdbApi = {
  discover: (type, query, options) =>
    apiGet(`/v1/tmdb/discover/${type}`, { params: { ...query }, ...options }),
  trending: (type, query, options) =>
    apiGet(`/v1/tmdb/trending/${type}`, { params: { ...query }, ...options }),
  search: (query, options) => apiGet("/v1/tmdb/search", { params: { ...query }, ...options }),
  searchPeople: (query, options) =>
    apiGet("/v1/tmdb/search/people", { params: { ...query }, ...options }),
  filmography: (id, query, options) =>
    apiGet(`/v1/tmdb/people/${id}/filmography`, { params: { ...query }, ...options }),
  genres: (type, query, options) =>
    apiGet(`/v1/tmdb/genres/${type}`, { params: { ...query }, ...options }),
  details: (type, id, query, options) =>
    apiGet(`/v1/tmdb/${type}/${id}`, { params: { ...query }, ...options }),
  episodes: (id, { seasons, ...query }, options) =>
    apiGet(`/v1/tmdb/tv/${id}/episodes`, { params: { ...query, seasons: seasons.join(",") }, ...options }),
  recommendations: (type, id, query, options) =>
    apiGet(`/v1/tmdb/${type}/${id}/recommendations`, { params: { ...query }, ...options }),
};

const DEFAULT_STATUS: Partial<Record<TmdbError["code"], number>> = {
  // Not a network failure: status 0 would be retried automatically.
  missing_key: 401,
  invalid_request: 400,
};

/** SDK errors become ApiErrors, so screens handle one error type for both sources. */
function toApiError(error: unknown): unknown {
  if (!(error instanceof TmdbError)) return error;
  return new ApiError({
    code: error.code,
    status: error.status ?? DEFAULT_STATUS[error.code] ?? 0,
    message: error.message,
    retryAfter: error.retryAfter,
  });
}

/** Runs a request against whichever source the user picked in Settings. */
export async function withTmdb<T>(run: (tmdb: TmdbApi) => Promise<T>): Promise<T> {
  await dataSourceReady;
  if (useDataSource.getState().source === "server") return run(serverTmdb);
  try {
    return await run(deviceTmdb);
  } catch (error) {
    throw toApiError(error);
  }
}

/** Asks TMDB whether a key works, before it is saved. Throws an ApiError if not. */
export async function verifyTmdbKey(key: string): Promise<void> {
  try {
    await createTmdbClient({ apiKey: key }).verifyKey();
  } catch (error) {
    throw toApiError(error);
  }
}
