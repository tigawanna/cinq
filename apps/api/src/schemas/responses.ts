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

const syncedEvent = z.object({
  globalSeq: z.number(),
  eventId: z.string(),
  collectionId: z.enum(["lists", "list_items"]),
  type: z.enum(["update", "delete"]),
  key: z.string(),
  payload: z.record(z.string(), z.unknown()),
  timestamp: z.number(),
  cursor: z.string(),
});

const backendId = z.string().optional().meta({
  description:
    "Which library this is. Missing: we have nothing of this person. A phone that had another one stops.",
});

export const pullResponse = z
  .object({ events: z.array(syncedEvent), cursor: z.string(), hasMore: z.boolean(), backendId })
  .meta({ id: "PullResponse" });

export const pushResponse = z
  .object({
    confirmed: z.array(z.object({ eventId: z.string(), globalSeq: z.number() })),
    failed: z.array(
      z.object({
        eventId: z.string(),
        message: z.string(),
        code: z.string(),
        retryable: z.literal(false),
      }),
    ),
    backendId,
  })
  .meta({ id: "PushResponse" });

export const friend = z.object({ uid: z.string(), name: z.string() }).meta({ id: "Friend" });
export const friendsResponse = z
  .object({ friends: z.array(friend) })
  .meta({ id: "FriendsResponse" });
export const friendInvite = z
  .object({ code: z.string(), expiresAt: z.number() })
  .meta({ id: "FriendInvite" });

export const friendListsResponse = z
  .object({
    lists: z.array(
      z.object({
        owner: friend,
        id: z.string(),
        name: z.string().nullable(),
        count: z.number(),
        changes: z.number().meta({ description: "Since you last read it." }),
        pinned: z.boolean(),
      }),
    ),
    next: z.string().nullable(),
  })
  .meta({ id: "FriendListsResponse" });

export const readListResponse = z
  .object({
    list: z.object({
      id: z.string(),
      name: z.string().nullable(),
      visibility: z.enum(["private", "friends", "public"]),
      show_status: z.boolean(),
      owner: friend,
    }),
    items: z.array(z.record(z.string(), z.unknown())),
    reader: z.object({ seen: z.number(), pinned: z.boolean() }),
    removed: z.array(z.string()),
    cursor: z.number(),
    hasMore: z.boolean(),
  })
  .meta({ id: "ReadListResponse" });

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
        "lists_unavailable",
        "too_large",
        "busy",
        "internal_error",
      ]),
      message: z.string(),
      retryAfter: z.number().optional().meta({ description: "Seconds; present on 429." }),
    }),
  })
  .meta({ id: "ApiError" });
