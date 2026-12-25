/**
 * Response schemas, used only to document the spec (responses are not
 * validated at runtime). TMDB shapes belong to the SDK and are re-exported;
 * only the API's own bodies are defined here.
 */
import { z } from "zod";

export {
  filmography,
  genresResponse,
  mediaDetails,
  pagedMedia,
  pagedPeople,
  showEpisodes,
} from "@cinq/tmdb/schemas";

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
