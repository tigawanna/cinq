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
        "forbidden",
        "not_found",
        "conflict",
        "list_full",
        "too_large",
        "rate_limited",
        "upstream_error",
        "tmdb_not_configured",
        "auth_unavailable",
        "sharing_unavailable",
        "internal_error",
      ]),
      message: z.string(),
      retryAfter: z.number().optional().meta({ description: "Seconds; present on 429." }),
    }),
  })
  .meta({ id: "ApiError" });

/* ---------- shared lists ---------- */

export const inviteResponse = z
  .object({ code: z.string().meta({ example: "7KQ2MXPA" }), expiresAt: z.number() })
  .meta({ id: "Invite" });

export const invitePreviewResponse = z
  .object({
    listId: z.string(),
    listName: z.string(),
    ownerName: z.string(),
    memberCount: z.number(),
    isMember: z.boolean(),
  })
  .meta({ id: "InvitePreview" });

export const joinResponse = z.object({ listId: z.string() }).meta({ id: "Joined" });

export const pushResponse = z
  .object({
    confirmed: z.array(z.object({ eventId: z.string(), globalSeq: z.number() })),
    failed: z.array(
      z.object({
        eventId: z.string(),
        message: z.string(),
        code: z.string(),
        retryable: z.boolean(),
      }),
    ),
  })
  .meta({ id: "PushResponse" });

export const pullResponse = z
  .object({
    events: z.array(
      z.object({
        globalSeq: z.number(),
        eventId: z.string(),
        collectionId: z.string(),
        type: z.enum(["update", "delete"]),
        key: z.string(),
        payload: z.record(z.string(), z.unknown()),
        timestamp: z.number(),
        cursor: z.string(),
      }),
    ),
    cursor: z.string(),
    hasMore: z.boolean(),
    backendId: z.string(),
  })
  .meta({ id: "PullResponse" });
