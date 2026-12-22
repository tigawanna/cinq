/**
 * Response schemas, used only to document the spec (responses are not
 * validated at runtime). Keep them in step with `../contract.ts`.
 */
import { z } from "zod";

const mediaBase = {
  id: z.number().int(),
  adult: z.boolean().optional(),
  backdrop_path: z.string().nullable(),
  poster_path: z.string().nullable(),
  genre_ids: z.array(z.number().int()).optional(),
  original_language: z.string(),
  overview: z.string(),
  popularity: z.number(),
  vote_average: z.number(),
  vote_count: z.number().int(),
};

export const movieResult = z
  .object({
    ...mediaBase,
    media_type: z.literal("movie"),
    title: z.string(),
    original_title: z.string(),
    release_date: z.string().meta({ description: "YYYY-MM-DD, may be empty." }),
    video: z.boolean().optional(),
  })
  .meta({ id: "MovieResult" });

export const tvResult = z
  .object({
    ...mediaBase,
    media_type: z.literal("tv"),
    name: z.string(),
    original_name: z.string(),
    first_air_date: z.string().meta({ description: "YYYY-MM-DD, may be empty." }),
    origin_country: z.array(z.string()).optional(),
  })
  .meta({ id: "TvResult" });

export const mediaResult = z
  .discriminatedUnion("media_type", [movieResult, tvResult])
  .meta({ id: "MediaResult" });

export const paged = <T extends z.ZodType>(item: T) =>
  z.object({
    page: z.number().int(),
    results: z.array(item),
    total_pages: z.number().int(),
    total_results: z.number().int(),
  });

export const pagedMedia = paged(mediaResult).meta({ id: "PagedMedia" });

export const genresResponse = z
  .object({
    genres: z.array(z.object({ id: z.number().int(), name: z.string() }).meta({ id: "Genre" })),
  })
  .meta({ id: "GenresResponse" });

const video = z
  .object({
    id: z.string(),
    key: z.string(),
    name: z.string(),
    site: z.string(),
    type: z.string(),
    official: z.boolean().optional(),
    published_at: z.string().optional(),
  })
  .meta({ id: "Video" });

const castMember = z
  .object({
    id: z.number().int(),
    name: z.string(),
    character: z.string().optional(),
    profile_path: z.string().nullable(),
    order: z.number().int().optional(),
  })
  .meta({ id: "CastMember" });

const crewMember = z
  .object({
    id: z.number().int(),
    name: z.string(),
    job: z.string(),
    department: z.string(),
    profile_path: z.string().nullable(),
  })
  .meta({ id: "CrewMember" });

const detailsExtras = {
  genres: genresResponse.shape.genres,
  status: z.string().optional(),
  tagline: z.string().nullable().optional(),
  homepage: z.string().nullable().optional(),
  videos: z.object({ results: z.array(video) }).optional(),
  credits: z.object({ cast: z.array(castMember), crew: z.array(crewMember) }).optional(),
  external_ids: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional(),
};

export const movieDetails = movieResult
  .omit({ genre_ids: true })
  .extend({
    ...detailsExtras,
    runtime: z.number().int().nullable(),
    imdb_id: z.string().nullable().optional(),
    budget: z.number().optional(),
    revenue: z.number().optional(),
  })
  .meta({ id: "MovieDetails" });

export const tvDetails = tvResult
  .omit({ genre_ids: true })
  .extend({
    ...detailsExtras,
    number_of_seasons: z.number().int(),
    number_of_episodes: z.number().int(),
    episode_run_time: z.array(z.number().int()).optional(),
    last_air_date: z.string().nullable().optional(),
    in_production: z.boolean().optional(),
    seasons: z
      .array(
        z.object({
          id: z.number().int(),
          name: z.string(),
          season_number: z.number().int(),
          episode_count: z.number().int(),
          air_date: z.string().nullable(),
          poster_path: z.string().nullable(),
        }),
      )
      .optional(),
  })
  .meta({ id: "TvDetails" });

export const mediaDetails = z
  .discriminatedUnion("media_type", [movieDetails, tvDetails])
  .meta({ id: "MediaDetails" });

export const healthResponse = z
  .object({ ok: z.literal(true), service: z.literal("cinq-api"), tmdbConfigured: z.boolean() })
  .meta({ id: "HealthResponse" });

export const apiErrorBody = z
  .object({
    error: z.object({
      code: z.enum([
        "bad_request",
        "unauthorized",
        "not_found",
        "rate_limited",
        "upstream_error",
        "tmdb_not_configured",
        "auth_unavailable",
        "internal_error",
      ]),
      message: z.string(),
      retryAfter: z.number().optional().meta({ description: "Seconds; present on 429." }),
    }),
  })
  .meta({ id: "ApiError" });
