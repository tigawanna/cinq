/** What phones may ask of the list and friend routes. */
import { z } from "zod";

/** One request reads and writes this many rows at the most. The phone sends less at once when it gets a 413. */
export const MAX_PUSH_EVENTS = 50;

/** As `event-sourced-sqlite` sends it. What is in a payload is checked for each event, so one bad row doesn't hold up the rest. */
export const pushedEvent = z.object({
  eventId: z.string().min(1).max(100),
  collectionId: z.string().max(50),
  type: z.enum(["insert", "update", "delete"]),
  key: z.string().max(300),
  payload: z.record(z.string(), z.unknown()),
  previous: z.record(z.string(), z.unknown()).nullish(),
  /** The version of the row that this edit was made on. */
  baseVersion: z.string().nullish(),
  timestamp: z.number(),
});

/** The size is checked in the route, where it can be a 413. */
export const pushBody = z.array(pushedEvent).min(1, "Nothing to push");

const position = z
  .string()
  .regex(/^\d{1,15}$/, "Must be a whole number")
  .default("0")
  .transform(Number);

/** At most `max`, whatever was asked for. */
const limit = (usual: number, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d{0,5}$/, "limit must be a whole number above 0")
    .default(String(usual))
    .transform((text) => Math.min(Number(text), max));

export const pullQuery = z.object({
  since: position.meta({ description: "The last `globalSeq` this phone has." }),
  limit: limit(50, 500),
});

export const readListQuery = z.object({
  after: position.meta({ description: "The `cursor` of the page before." }),
  limit: limit(50, 50),
});

export const friendListsQuery = z.object({
  after: z.string().max(128).default("").meta({ description: "`next` of the page before." }),
  limit: limit(50, 50),
});

const uid = z.string().min(1).max(128);
export const friendParam = z.object({ uid });
export const listParam = z.object({ uid, listId: z.string().min(1).max(100) });
export const inviteParam = z.object({
  code: z
    .string()
    .transform((code) => code.toUpperCase().replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^[2-9A-Z]{8}$/, "That is not an invite code")),
});

export const markBody = z.object({
  /** The `cursor` up to where they have seen it. */
  seen: z.int().nonnegative().optional(),
  pinned: z.boolean().optional(),
});
