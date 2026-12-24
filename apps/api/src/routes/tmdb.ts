import { createTmdbClient } from "@cinq/tmdb";
import { type Context, Hono } from "hono";
import { describeRoute } from "hono-openapi";
import type { AppEnv } from "../lib/env";
import { commonErrorResponses, jsonOk, notFoundResponse, validate } from "../lib/openapi";
import { CACHE_TTL, cacheControl } from "../middleware/cache";
import {
  discoverQuery,
  episodesQuery,
  languageQuery,
  mediaIdParam,
  mediaTypeParam,
  pageLanguageQuery,
  peopleQuery,
  personIdParam,
  searchQuery,
  trendingQuery,
} from "../schemas/query";
import {
  filmography,
  genresResponse,
  mediaDetails,
  pagedMedia,
  pagedPeople,
  showEpisodes,
} from "../schemas/responses";

/** The key is read per request, so `wrangler secret put` rotates it with no deploy. */
const tmdb = (c: Context<AppEnv>) => createTmdbClient({ apiKey: c.env.TMDB_API_KEY });

export const tmdbRoutes = new Hono<AppEnv>()
  .get(
    "/discover/:type",
    describeRoute({
      tags: ["discover"],
      summary: "Latest released movies or tv shows",
      description:
        "Newest released first (up to today, UTC), with at least 10 votes unless overridden. Set released_from or released_until for another range, also in the future.",
      responses: { ...jsonOk(pagedMedia), ...commonErrorResponses },
    }),
    validate("param", mediaTypeParam),
    validate("query", discoverQuery),
    async (c) => {
      const { type } = c.req.valid("param");
      const data = await tmdb(c).discover(type, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(data);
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
      const data = await tmdb(c).trending(type, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(data);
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
      const data = await tmdb(c).search(c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(data);
    },
  )
  .get(
    "/search/people",
    describeRoute({
      tags: ["search"],
      summary: "Search actors and other people by name",
      responses: { ...jsonOk(pagedPeople), ...commonErrorResponses },
    }),
    validate("query", peopleQuery),
    async (c) => {
      const data = await tmdb(c).searchPeople(c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(data);
    },
  )
  .get(
    "/people/:id/filmography",
    describeRoute({
      tags: ["details"],
      summary: "The movies and shows someone acted in",
      responses: { ...jsonOk(filmography), ...commonErrorResponses, 404: notFoundResponse },
    }),
    validate("param", personIdParam),
    validate("query", languageQuery),
    async (c) => {
      const data = await tmdb(c).filmography(c.req.valid("param").id, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.detail));
      return c.json(data);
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
      const data = await tmdb(c).genres(type, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.detail));
      return c.json(data);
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
      const data = await tmdb(c).recommendations(type, id, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.list));
      return c.json(data);
    },
  )
  .get(
    "/:type{tv}/:id/episodes",
    describeRoute({
      tags: ["details"],
      summary: "The episodes of some seasons of a show, with their air dates",
      responses: { ...jsonOk(showEpisodes), ...commonErrorResponses, 404: notFoundResponse },
    }),
    validate("param", mediaIdParam),
    validate("query", episodesQuery),
    async (c) => {
      const data = await tmdb(c).episodes(c.req.valid("param").id, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.detail));
      return c.json(data);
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
      const data = await tmdb(c).details(type, id, c.req.valid("query"));
      c.header("Cache-Control", cacheControl(CACHE_TTL.detail));
      return c.json(data);
    },
  );
