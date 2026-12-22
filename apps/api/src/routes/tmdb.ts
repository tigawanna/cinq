import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import type {
  DetailsFor,
  DiscoverResponse,
  GenresResponse,
  Paged,
  RecommendationsResponse,
  SearchResponse,
  TrendingResponse,
} from "../contract";
import {
  discoverParams,
  keepMovieAndTv,
  requireTmdbKey,
  tagResults,
  tmdbFetch,
} from "../data-access-layer/tmdb";
import type { AppEnv } from "../lib/env";
import { commonErrorResponses, jsonOk, notFoundResponse, validate } from "../lib/openapi";
import { CACHE_TTL, cacheControl } from "../middleware/cache";
import {
  discoverQuery,
  languageQuery,
  mediaIdParam,
  mediaTypeParam,
  pageLanguageQuery,
  searchQuery,
  trendingQuery,
} from "../schemas/query";
import { genresResponse, mediaDetails, pagedMedia } from "../schemas/responses";

type RawPaged = Paged<Record<string, unknown>>;

export const tmdbRoutes = new Hono<AppEnv>()
  .get(
    "/discover/:type",
    describeRoute({
      tags: ["discover"],
      summary: "Latest released movies or tv shows",
      description:
        "Newest released first (up to today, UTC), with at least 10 votes unless overridden.",
      responses: { ...jsonOk(pagedMedia), ...commonErrorResponses },
    }),
    validate("param", mediaTypeParam),
    validate("query", discoverQuery),
    async (c) => {
      const { type } = c.req.valid("param");
      const params = discoverParams(type, c.req.valid("query"));
      const key = requireTmdbKey(c.env);
      const data = await tmdbFetch<RawPaged>(key, `/discover/${type}`, params);
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(tagResults(data, type) as unknown as DiscoverResponse<typeof type>);
    },
  )
  .get(
    "/trending/:type",
    describeRoute({
      tags: ["discover"],
      summary: "Trending movies or tv shows",
      responses: { ...jsonOk(pagedMedia), ...commonErrorResponses },
    }),
    validate("param", mediaTypeParam),
    validate("query", trendingQuery),
    async (c) => {
      const { type } = c.req.valid("param");
      const { window, ...params } = c.req.valid("query");
      const key = requireTmdbKey(c.env);
      const data = await tmdbFetch<RawPaged>(key, `/trending/${type}/${window}`, params);
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(tagResults(data, type) as unknown as TrendingResponse<typeof type>);
    },
  )
  .get(
    "/search",
    describeRoute({
      tags: ["search"],
      summary: "Search movies and tv shows",
      responses: { ...jsonOk(pagedMedia), ...commonErrorResponses },
    }),
    validate("query", searchQuery),
    async (c) => {
      const { query, type, ...common } = c.req.valid("query");
      const params = { ...common, query, include_adult: "false" };
      const key = requireTmdbKey(c.env);
      const data = await tmdbFetch<RawPaged>(key, `/search/${type}`, params);
      const body = type === "multi" ? keepMovieAndTv(data) : tagResults(data, type);
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(body as unknown as SearchResponse);
    },
  )
  .get(
    "/genres/:type",
    describeRoute({
      tags: ["genres"],
      summary: "Genre list for movies or tv",
      responses: { ...jsonOk(genresResponse), ...commonErrorResponses },
    }),
    validate("param", mediaTypeParam),
    validate("query", languageQuery),
    async (c) => {
      const { type } = c.req.valid("param");
      const key = requireTmdbKey(c.env);
      const data = await tmdbFetch<GenresResponse>(
        key,
        `/genre/${type}/list`,
        c.req.valid("query"),
      );
      c.header("Cache-Control", cacheControl(CACHE_TTL.detail));
      return c.json({ genres: data.genres ?? [] } satisfies GenresResponse);
    },
  )
  .get(
    "/:type{movie|tv}/:id/recommendations",
    describeRoute({
      tags: ["details"],
      summary: "Recommendations for a movie or tv show",
      responses: { ...jsonOk(pagedMedia), ...commonErrorResponses, 404: notFoundResponse },
    }),
    validate("param", mediaIdParam),
    validate("query", pageLanguageQuery),
    async (c) => {
      const { type, id } = c.req.valid("param");
      const key = requireTmdbKey(c.env);
      const data = await tmdbFetch<RawPaged>(
        key,
        `/${type}/${id}/recommendations`,
        c.req.valid("query"),
      );
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(tagResults(data, type) as unknown as RecommendationsResponse<typeof type>);
    },
  )
  .get(
    "/:type{movie|tv}/:id",
    describeRoute({
      tags: ["details"],
      summary: "Movie or tv details, with videos, credits and external ids",
      responses: { ...jsonOk(mediaDetails), ...commonErrorResponses, 404: notFoundResponse },
    }),
    validate("param", mediaIdParam),
    validate("query", languageQuery),
    async (c) => {
      const { type, id } = c.req.valid("param");
      const key = requireTmdbKey(c.env);
      const data = await tmdbFetch<Record<string, unknown>>(key, `/${type}/${id}`, {
        ...c.req.valid("query"),
        append_to_response: "videos,credits,external_ids",
      });
      c.header("Cache-Control", cacheControl(CACHE_TTL.detail));
      return c.json({ ...data, media_type: type } as unknown as DetailsFor<typeof type>);
    },
  );
