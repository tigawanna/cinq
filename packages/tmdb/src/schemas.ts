/**
 * What the SDK returns, as zod schemas. This is the single source of truth:
 * `types.ts` infers the TypeScript types from here, and the API documents its
 * responses with the same schemas.
 *
 * Kept out of the main entry point (`@cinq/tmdb/schemas`) so that callers who
 * only need the client and the types don't load zod.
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

export const person = z
  .object({
    id: z.number().int(),
    name: z.string(),
    profile_path: z.string().nullable(),
    known_for: z.array(z.string()).meta({ description: "Titles, best known first." }),
  })
  .meta({ id: "Person" });

export const pagedPeople = paged(person).meta({ id: "PagedPeople" });

export const filmography = z
  .object({ id: z.number().int(), results: z.array(mediaResult) })
  .meta({ id: "Filmography" });

export const genre = z.object({ id: z.number().int(), name: z.string() }).meta({ id: "Genre" });

export const genresResponse = z.object({ genres: z.array(genre) }).meta({ id: "GenresResponse" });

export const video = z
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

export const castMember = z
  .object({
    id: z.number().int(),
    name: z.string(),
    character: z.string().optional(),
    profile_path: z.string().nullable(),
    order: z.number().int().optional(),
  })
  .meta({ id: "CastMember" });

export const crewMember = z
  .object({
    id: z.number().int(),
    name: z.string(),
    job: z.string(),
    department: z.string(),
    profile_path: z.string().nullable(),
  })
  .meta({ id: "CrewMember" });

/** An episode as shown in show details. Dates are calendar dates, without a time or zone. */
export const episode = z
  .object({
    season_number: z.number().int(),
    episode_number: z.number().int(),
    name: z.string(),
    air_date: z.string().nullable().meta({ description: "YYYY-MM-DD." }),
    runtime: z.number().int().nullable(),
  })
  .meta({ id: "Episode" });

export const showEpisodes = z
  .object({
    id: z.number().int(),
    seasons: z.array(z.object({ season_number: z.number().int(), episodes: z.array(episode) })),
  })
  .meta({ id: "ShowEpisodes" });

export const countryReleases = z
  .object({
    iso_3166_1: z.string(),
    release_dates: z.array(
      z.object({
        release_date: z
          .string()
          .meta({ description: "An ISO time; only the date means something." }),
        type: z.number().int().meta({
          description:
            "1 premiere, 2 theatrical (limited), 3 theatrical, 4 digital, 5 physical, 6 TV.",
        }),
      }),
    ),
  })
  .meta({ id: "CountryReleases" });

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
    release_dates: z.object({ results: z.array(countryReleases) }).optional(),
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
    last_episode_to_air: episode.nullable().optional(),
    next_episode_to_air: episode.nullable().optional(),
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
