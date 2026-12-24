/** What phones may send for shared lists. Error messages reach the person who made the edit. */
import { z } from "zod";

export const MAX_PUSH_EVENTS = 500;
/**
 * Each transaction takes up to 3 calls to D1, and Workers Free allows 50 per
 * request. The phone splits a push in half when it gets a 413.
 */
export const MAX_PUSH_TRANSACTIONS = 16;

export const pushedEvent = z.object({
  eventId: z.string().min(1).max(100),
  txId: z.string().min(1).max(100),
  collectionId: z.string().max(50),
  type: z.enum(["insert", "update", "delete"]),
  key: z.string().max(300),
  payload: z.record(z.string(), z.unknown()),
});
export type PushedEvent = z.infer<typeof pushedEvent>;

/** The size is checked in the route, where it can be a 413. */
export const pushBody = z.array(pushedEvent).min(1, "Nothing to push");

export const pullQuery = z.object({
  since: z
    .string()
    .regex(/^\d{1,15}$/, "since must be a non-negative integer")
    .default("0")
    .transform(Number)
    .meta({ description: "The last `globalSeq` this phone has." }),
});

const listId = z.uuid("Not a list id");
export const listParam = z.object({ listId });
export const memberParam = listParam.extend({ uid: z.string().min(1).max(128) });
export const inviteParam = z.object({
  code: z
    .string()
    .transform((code) => code.toUpperCase().replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^[2-9A-Z]{8}$/, "That is not an invite code")),
});

/* ---------- rows ---------- */

const tmdbTitle = {
  id: z.int().positive(),
  media_type: z.enum(["movie", "tv"]),
};
const imagePath = z
  .string()
  .regex(/^\/[\w.-]{1,100}$/)
  .nullable();
const timestamp = z.int().nonnegative();

export const listInput = z.object({
  name: z.string().trim().min(1, "A list needs a name").max(60, "That name is too long"),
  created_at: timestamp.optional(),
});

export const itemInput = z.object({
  ...tmdbTitle,
  title: z.string().min(1).max(300),
  poster_path: imagePath,
  backdrop_path: imagePath,
  release_date: z.string().max(10).nullable(),
  vote_average: z.number().min(0).max(10).nullable(),
  added_at: timestamp,
});

export const markInput = z.object({
  ...tmdbTitle,
  watched_at: timestamp.nullable(),
  rating: z
    .int("Ratings are whole numbers")
    .min(1, "Ratings go from 1 to 5")
    .max(5, "Ratings go from 1 to 5")
    .nullable(),
});
