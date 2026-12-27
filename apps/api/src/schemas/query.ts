/**
 * Request schemas: they validate and normalize input, and document it in the
 * OpenAPI spec. Error messages are what the client sees in a 400.
 */
import {
  clampPage,
  DEFAULT_MIN_VOTES,
  DISCOVER_SORTS,
  isCalendarDate,
  type DiscoverSortBy,
  MAX_PAGE,
  MAX_QUERY_LENGTH,
  MAX_SEASONS_PER_REQUEST,
} from "@cinq/tmdb";
import { z } from "zod";

/** Blank or whitespace-only query values count as absent; others are trimmed. */
const optionalText = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : v), schema.optional());

/* ---------- path params ---------- */

export const mediaTypeParam = z.object({
  type: z.enum(["movie", "tv"], { error: `type must be "movie" or "tv"` }),
});

const tmdbId = z
  .string()
  .regex(/^\d{1,10}$/, "id must be a positive integer")
  .refine((v) => Number(v) > 0, "id must be a positive integer")
  .transform(Number)
  .meta({ description: "TMDB id.", example: "550" });

export const mediaIdParam = mediaTypeParam.extend({ id: tmdbId });
export const personIdParam = z.object({ id: tmdbId });

/* ---------- shared query params ---------- */

export const commonQuery = z.object({
  page: z
    .string()
    .optional()
    .transform((v) => clampPage(Number.parseInt(v ?? "", 10)))
    .meta({
      description: `1..${MAX_PAGE}. Out of range or invalid values are clamped.`,
      example: "1",
    }),
  language: optionalText(
    z.string().regex(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/, "language must look like en or en-US"),
  ).meta({ example: "en-US" }),
  region: optionalText(
    z
      .string()
      .regex(/^([A-Za-z]{2}|global)$/i, "region must be an ISO 3166-1 code like KE")
      .transform((r) => (r.toLowerCase() === "global" ? undefined : r.toUpperCase())),
  ).meta({ description: 'ISO 3166-1 alpha-2. "global" means no region.', example: "KE" }),
});

/** Routes that only take a language (details, genres). */
export const languageQuery = commonQuery.pick({ language: true });

/** Which seasons to send the episodes of. */
export const episodesQuery = languageQuery.extend({
  seasons: z
    .string({ error: "seasons is required" })
    .regex(/^\d{1,4}(,\d{1,4})*$/, "seasons must be season numbers separated by commas")
    .transform((value) => [...new Set(value.split(",").map(Number))])
    .refine((seasons) => seasons.length <= MAX_SEASONS_PER_REQUEST, {
      error: `at most ${MAX_SEASONS_PER_REQUEST} seasons per request`,
    })
    .meta({ description: "Season numbers. 0 is the specials.", example: "1,2" }),
});

/** Recommendations take a page and a language, no region. */
export const pageLanguageQuery = commonQuery.pick({ page: true, language: true });

const calendarDate = (name: string) =>
  optionalText(z.string().refine(isCalendarDate, `${name} must look like 2027-01-31`));

/* ---------- /trending/:type ---------- */

export const trendingQuery = commonQuery.extend({
  window: optionalText(z.enum(["day", "week"], { error: `window must be "day" or "week"` }))
    .transform((w) => w ?? "week")
    .meta({ description: 'Default "week".' }),
});

/* ---------- /discover/:type ---------- */

const allSorts = [...new Set([...DISCOVER_SORTS.movie, ...DISCOVER_SORTS.tv])] as [
  DiscoverSortBy,
  ...DiscoverSortBy[],
];

export const discoverQuery = commonQuery.extend({
  sort_by: optionalText(
    z.enum(allSorts, { error: `sort_by must be one of ${allSorts.join(", ")}` }),
  ).meta({
    description: `Default: newest released first. movie: ${DISCOVER_SORTS.movie.join(", ")}. tv: ${DISCOVER_SORTS.tv.join(", ")}.`,
  }),
  with_genres: optionalText(
    z.string().regex(/^\d+([,|]\d+)*$/, "with_genres must be genre ids separated by , or |"),
  ).meta({ description: "Comma (AND) or pipe (OR) separated genre ids.", example: "28,12" }),
  with_original_language: optionalText(
    z.string().regex(/^[a-z]{2}$/, "with_original_language must be an ISO 639-1 code"),
  ).meta({ example: "en" }),
  "vote_count.gte": optionalText(
    z
      .string()
      .regex(/^\d{1,7}$/, "vote_count.gte must be a non-negative integer")
      .transform(Number),
  ).meta({
    description: `Default ${DEFAULT_MIN_VOTES}, or 0 when released_from or released_until is set.`,
  }),
  released_from: calendarDate("released_from").meta({
    description: "First release on or after this date. May be in the future.",
    example: "2027-01-01",
  }),
  released_until: calendarDate("released_until").meta({
    description:
      "First release on or before this date. Default: today, unless released_from is set.",
    example: "2027-12-31",
  }),
  on_digital: optionalText(
    z
      .enum(["true", "false"], { error: "on_digital must be true or false" })
      .transform((value) => value === "true"),
  ).meta({ description: "Movies only: out on digital by now, in any country or in region." }),
  in_theatres: optionalText(
    z
      .enum(["true", "false"], { error: "in_theatres must be true or false" })
      .transform((value) => value === "true"),
  ).meta({
    description: "Movies only: with a date in theatres between released_from and released_until.",
  }),
});

/* ---------- /search ---------- */

const searchText = (example: string) =>
  z
    .string({ error: "query is required" })
    .trim()
    .min(1, "query is required")
    .max(MAX_QUERY_LENGTH, `query must be at most ${MAX_QUERY_LENGTH} characters`)
    .meta({ example });

export const peopleQuery = pageLanguageQuery.extend({ query: searchText("margot robbie") });

export const searchQuery = commonQuery.extend({
  query: searchText("dune"),
  type: optionalText(
    z.enum(["multi", "movie", "tv"], { error: `type must be "multi", "movie" or "tv"` }),
  )
    .transform((t) => t ?? "multi")
    .meta({ description: 'Default "multi" (movies and tv, never people).' }),
});
