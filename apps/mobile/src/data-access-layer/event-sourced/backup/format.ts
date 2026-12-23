import { z } from "zod";
import { watchlistKey, type WatchlistItem } from "../rows/watchlist-rows";

/**
 * The export file: plain JSON holding the saved titles. The event log stays on
 * the device; importing merges titles, so files from two phones can be combined
 * in any order.
 */

const FORMAT = "cinq-watchlist";
const VERSION = 1;

const itemSchema = z.object({
  list_id: z.string().min(1).max(64),
  id: z.number().int().positive(),
  media_type: z.enum(["movie", "tv"]),
  title: z.string(),
  poster_path: z.string().nullable(),
  backdrop_path: z.string().nullable(),
  release_date: z.string().nullable(),
  vote_average: z.number().nullable(),
  added_at: z.number(),
});

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.number().int(),
  exported_at: z.string(),
  items: z.array(z.unknown()),
});

/** The message is safe to show to the user. */
export class BackupError extends Error {}

export function serializeBackup(items: WatchlistItem[], now = new Date()): string {
  return JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      exported_at: now.toISOString(),
      items: items.map((item) => itemSchema.parse(item)),
    },
    null,
    2,
  );
}

export function parseBackup(text: string): WatchlistItem[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError("This isn't a Cinq watchlist file.");
  }
  const backup = backupSchema.safeParse(json);
  if (!backup.success) throw new BackupError("This isn't a Cinq watchlist file.");
  if (backup.data.version > VERSION) {
    throw new BackupError("This file is from a newer version of Cinq. Update the app first.");
  }
  // All or nothing: a damaged file should say so, not lose titles quietly.
  const items = z.array(itemSchema).safeParse(backup.data.items);
  if (!items.success) throw new BackupError("This watchlist file is damaged.");
  return items.data.map((item) => ({
    ...item,
    key: watchlistKey(item.media_type, item.id, item.list_id),
  }));
}
