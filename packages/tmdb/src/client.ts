import { TmdbError } from "./errors";
import {
  clampPage,
  discoverParams,
  MAX_QUERY_LENGTH,
  MAX_SEASONS_PER_REQUEST,
  type TmdbParams,
} from "./params";
import type {
  DetailsFor,
  DiscoverQuery,
  DiscoverResponse,
  Episode,
  EpisodesQuery,
  Filmography,
  GenresResponse,
  LanguageQuery,
  MediaType,
  Paged,
  PageLanguageQuery,
  PeopleQuery,
  PeopleResponse,
  Person,
  RecommendationsResponse,
  SearchQuery,
  SearchResponse,
  ShowEpisodes,
  TrendingQuery,
  TrendingResponse,
} from "./types";

export const TMDB_BASE = "https://api.themoviedb.org/3";

type MaybePromise<T> = T | Promise<T>;
type TmdbKey = string | null | undefined;

/** Everything the SDK needs from its caller. */
export interface TmdbClientOptions {
  /**
   * A v3 API key or a v4 read access token. Pass a function to have it read on
   * every request, e.g. when the user can change it while the app is running.
   */
  apiKey: TmdbKey | (() => MaybePromise<TmdbKey>);
  /** Defaults to the global `fetch`. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

/**
 * The catalogue operations, independent of who answers them. The SDK client
 * talks to TMDB directly; an app can implement the same interface on top of a
 * server and swap the two.
 */
export interface TmdbApi {
  /** Latest released titles, newest first unless `sort_by` says otherwise. */
  discover<T extends MediaType>(
    type: T,
    query?: DiscoverQuery<T>,
    options?: RequestOptions,
  ): Promise<DiscoverResponse<T>>;
  trending<T extends MediaType>(
    type: T,
    query?: TrendingQuery,
    options?: RequestOptions,
  ): Promise<TrendingResponse<T>>;
  /** Movies and shows; people are never returned. */
  search(query: SearchQuery, options?: RequestOptions): Promise<SearchResponse>;
  /** Actors and other people, by name. */
  searchPeople(query: PeopleQuery, options?: RequestOptions): Promise<PeopleResponse>;
  /** The movies and shows someone acted in, each once. No talk shows or award nights. */
  filmography(id: number, query?: LanguageQuery, options?: RequestOptions): Promise<Filmography>;
  genres(type: MediaType, query?: LanguageQuery, options?: RequestOptions): Promise<GenresResponse>;
  /** Details with videos, credits and external ids. Movies also have their release dates per country. */
  details<T extends MediaType>(
    type: T,
    id: number,
    query?: LanguageQuery,
    options?: RequestOptions,
  ): Promise<DetailsFor<T>>;
  /** The episodes of up to 20 seasons, in one request. Seasons TMDB doesn't have are left out. */
  episodes(id: number, query: EpisodesQuery, options?: RequestOptions): Promise<ShowEpisodes>;
  recommendations<T extends MediaType>(
    type: T,
    id: number,
    query?: PageLanguageQuery,
    options?: RequestOptions,
  ): Promise<RecommendationsResponse<T>>;
}

export interface TmdbClient extends TmdbApi {
  /** Resolves if TMDB accepts the key; otherwise throws a `TmdbError`. */
  verifyKey(options?: RequestOptions): Promise<void>;
}

type Raw = Record<string, unknown>;

/** v4 read access tokens are JWTs; v3 api keys are 32 hex chars. */
function isV4Token(key: string): boolean {
  return key.startsWith("eyJ");
}

function buildRequest(key: string, path: string, params: TmdbParams) {
  const all: TmdbParams = isV4Token(key) ? params : { ...params, api_key: key };
  // Built by hand: React Native's own URL classes are incomplete.
  const query = Object.entries(all)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`)
    .join("&");
  const headers: Record<string, string> = { accept: "application/json" };
  if (isV4Token(key)) headers.authorization = `Bearer ${key}`;
  return { url: `${TMDB_BASE}${path}${query ? `?${query}` : ""}`, headers };
}

function errorFromResponse(response: Response): TmdbError {
  const { status } = response;
  switch (status) {
    case 401:
    case 403:
      return new TmdbError("invalid_key", "TMDB rejected the API key", status);
    case 404:
      return new TmdbError("not_found", "Not found on TMDB", status);
    case 429: {
      const seconds = Number(response.headers.get("retry-after") ?? undefined);
      return new TmdbError(
        "rate_limited",
        "Too many requests to TMDB",
        status,
        Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : undefined,
      );
    }
    default:
      return new TmdbError("upstream_error", `TMDB request failed with status ${status}`, status);
  }
}

function tagResults(data: Paged<Raw>, mediaType: MediaType): Paged<Raw> {
  return {
    ...data,
    results: (data.results ?? []).map((result) => ({ ...result, media_type: mediaType })),
  };
}

function keepMovieAndTv(data: Paged<Raw>): Paged<Raw> {
  return {
    ...data,
    results: (data.results ?? []).filter(
      (result) => result.media_type === "movie" || result.media_type === "tv",
    ),
  };
}

function checkId(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new TmdbError("invalid_request", "id must be a positive integer");
  }
}

function checkQuery(query: string): string {
  const text = query.trim();
  if (!text || text.length > MAX_QUERY_LENGTH) {
    throw new TmdbError("invalid_request", `query must be 1 to ${MAX_QUERY_LENGTH} characters`);
  }
  return text;
}

function toPerson(raw: Raw): Person {
  const titles = Array.isArray(raw.known_for) ? (raw.known_for as Raw[]) : [];
  return {
    id: Number(raw.id),
    name: typeof raw.name === "string" ? raw.name : "",
    profile_path: typeof raw.profile_path === "string" ? raw.profile_path : null,
    known_for: titles
      .map((title) => title.title ?? title.name)
      .filter((title): title is string => typeof title === "string"),
  };
}

/** Someone being themselves on TV is a guest or a nominee. In a movie it can be a real part. */
function isRole({ media_type, character }: Raw): boolean {
  const part = typeof character === "string" ? character : "";
  if (part.includes("archive footage")) return false;
  if (media_type === "tv") return !/^(self|himself|herself|themselves)\b/i.test(part);
  return media_type === "movie";
}

/** TMDB sends one entry per part played, so a title can come back twice. */
function toFilmography(id: number, cast: Raw[]): Filmography {
  const titles = new Map<string, Raw>();
  for (const credit of cast.filter(isRole)) {
    const { character: _character, credit_id: _creditId, order: _order, ...title } = credit;
    const key = `${title.media_type}:${title.id}`;
    if (!titles.has(key)) titles.set(key, title);
  }
  return { id, results: [...titles.values()] as unknown as Filmography["results"] };
}

/** Drops guest stars and crew, which are most of what TMDB sends. */
function toEpisode(raw: Raw, season: number): Episode {
  return {
    season_number: season,
    episode_number: Number(raw.episode_number),
    name: typeof raw.name === "string" ? raw.name : "",
    air_date: typeof raw.air_date === "string" && raw.air_date ? raw.air_date : null,
    runtime: typeof raw.runtime === "number" ? raw.runtime : null,
  };
}

export function createTmdbClient(config: TmdbClientOptions): TmdbClient {
  async function get<T>(
    path: string,
    params: TmdbParams = {},
    { signal }: RequestOptions = {},
  ): Promise<T> {
    const key = (
      typeof config.apiKey === "function" ? await config.apiKey() : config.apiKey
    )?.trim();
    if (!key) throw new TmdbError("missing_key", "No TMDB API key is set");

    const { url, headers } = buildRequest(key, path, params);
    const send = config.fetch ?? ((input, init) => globalThis.fetch(input, init));
    let response: Response;
    try {
      response = await send(url, { headers, signal });
    } catch (error) {
      if (signal?.aborted) throw error;
      // Drop the underlying error: it can contain the URL, and so the key.
      throw new TmdbError("network_error", "TMDB is unreachable");
    }
    if (!response.ok) throw errorFromResponse(response);
    try {
      return (await response.json()) as T;
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new TmdbError("invalid_response", "TMDB returned an invalid response", response.status);
    }
  }

  // TMDB's responses are trusted, not validated: the casts below are where raw
  // JSON becomes the types in `types.ts`.
  return {
    async discover<T extends MediaType>(
      type: T,
      query: DiscoverQuery<T> = {},
      options?: RequestOptions,
    ) {
      const params = discoverParams(type, query as DiscoverQuery);
      const data = await get<Paged<Raw>>(`/discover/${type}`, params, options);
      return tagResults(data, type) as unknown as DiscoverResponse<T>;
    },

    async trending<T extends MediaType>(
      type: T,
      { window = "week", page, language, region }: TrendingQuery = {},
      options?: RequestOptions,
    ) {
      const params = { page: clampPage(page), language, region };
      const data = await get<Paged<Raw>>(`/trending/${type}/${window}`, params, options);
      return tagResults(data, type) as unknown as TrendingResponse<T>;
    },

    async search({ query, type = "multi", page, language, region }, options) {
      const params = {
        query: checkQuery(query),
        page: clampPage(page),
        language,
        region,
        include_adult: "false",
      };
      const data = await get<Paged<Raw>>(`/search/${type}`, params, options);
      const body = type === "multi" ? keepMovieAndTv(data) : tagResults(data, type);
      return body as unknown as SearchResponse;
    },

    async searchPeople({ query, page, language }, options) {
      const params = {
        query: checkQuery(query),
        page: clampPage(page),
        language,
        include_adult: "false",
      };
      const data = await get<Paged<Raw>>("/search/person", params, options);
      return { ...data, results: (data.results ?? []).map(toPerson) };
    },

    // Discover can't do this for shows: TMDB ignores `with_cast` there and sends everything.
    async filmography(id, { language } = {}, options) {
      checkId(id);
      const data = await get<{ cast?: Raw[] }>(
        `/person/${id}/combined_credits`,
        { language },
        options,
      );
      return toFilmography(id, data.cast ?? []);
    },

    async genres(type, { language } = {}, options) {
      const data = await get<Partial<GenresResponse>>(`/genre/${type}/list`, { language }, options);
      return { genres: data.genres ?? [] };
    },

    async details<T extends MediaType>(
      type: T,
      id: number,
      { language }: LanguageQuery = {},
      options?: RequestOptions,
    ) {
      checkId(id);
      const extras = ["videos", "credits", "external_ids"];
      if (type === "movie") extras.push("release_dates");
      const params = { language, append_to_response: extras.join(",") };
      const data = await get<Raw>(`/${type}/${id}`, params, options);
      return { ...data, media_type: type } as unknown as DetailsFor<T>;
    },

    async episodes(id, { seasons, language }, options) {
      checkId(id);
      const wanted = [...new Set(seasons)];
      const valid = wanted.every((season) => Number.isSafeInteger(season) && season >= 0);
      if (!valid || wanted.length === 0 || wanted.length > MAX_SEASONS_PER_REQUEST) {
        throw new TmdbError(
          "invalid_request",
          `seasons must be 1 to ${MAX_SEASONS_PER_REQUEST} season numbers`,
        );
      }
      const parts = wanted.map((season) => `season/${season}`);
      const params = { language, append_to_response: parts.join(",") };
      const data = await get<Raw>(`/tv/${id}`, params, options);
      return {
        id,
        seasons: wanted.flatMap((season) => {
          const found = data[`season/${season}`] as { episodes?: Raw[] } | undefined;
          if (!Array.isArray(found?.episodes)) return [];
          return [
            {
              season_number: season,
              episodes: found.episodes.map((episode) => toEpisode(episode, season)),
            },
          ];
        }),
      };
    },

    async recommendations<T extends MediaType>(
      type: T,
      id: number,
      { page, language }: PageLanguageQuery = {},
      options?: RequestOptions,
    ) {
      checkId(id);
      const params = { page: clampPage(page), language };
      const data = await get<Paged<Raw>>(`/${type}/${id}/recommendations`, params, options);
      return tagResults(data, type) as unknown as RecommendationsResponse<T>;
    },

    async verifyKey(options) {
      await get("/authentication", {}, options);
    },
  };
}
