import {
  mutedTitles,
  watchedEpisodes,
  watchedMovies,
  watchlistItems,
  watchlists,
} from "@cinq/db/phone/private-lists";
import type { ProgressData } from "../event-sourced/backup/format";
import type { WatchlistData } from "../event-sourced/rows/watchlist-rows";
import type { AppDatabase } from "./open-database";
import { episodeKey, titleKey } from "./progress/keys";

/** SQLite takes 32,766 values per statement; an item has 10. */
const ROWS_PER_INSERT = 1000;

function chunks<T>(rows: readonly T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / ROWS_PER_INSERT) }, (_, index) =>
    rows.slice(index * ROWS_PER_INSERT, (index + 1) * ROWS_PER_INSERT),
  );
}

/** Adds what isn't here yet. Never changes a row. Call it inside a transaction. */
export function insertMissing(db: AppDatabase["db"], { lists, items }: WatchlistData) {
  let addedLists = 0;
  let addedItems = 0;
  // Only the columns: an old row may carry fields that are not in the table.
  for (const rows of chunks(lists)) {
    const inserted = db.insert(watchlists).values(rows).onConflictDoNothing();
    addedLists += inserted.returning({ id: watchlists.id }).all().length;
  }
  for (const rows of chunks(items)) {
    const inserted = db.insert(watchlistItems).values(rows).onConflictDoNothing();
    addedItems += inserted.returning({ key: watchlistItems.key }).all().length;
  }
  return { lists: addedLists, added: addedItems };
}

/** The same for what was watched. What is here stays as it is. */
export function insertMissingProgress(
  db: AppDatabase["db"],
  { watched_episodes, watched_movies, muted_titles }: ProgressData,
) {
  let watched = 0;
  for (const rows of chunks(watched_episodes)) {
    const values = rows.map((row) => ({ ...row, key: episodeKey(row.show_id, row.season, row.episode) }));
    watched += db.insert(watchedEpisodes).values(values).onConflictDoNothing().returning({ key: watchedEpisodes.key }).all().length;
  }
  for (const rows of chunks(watched_movies)) {
    const values = rows.map((row) => ({ ...row, key: titleKey("movie", row.id) }));
    watched += db.insert(watchedMovies).values(values).onConflictDoNothing().returning({ key: watchedMovies.key }).all().length;
  }
  for (const rows of chunks(muted_titles)) {
    const values = rows.map((row) => ({ ...row, key: titleKey(row.media_type, row.id) }));
    db.insert(mutedTitles).values(values).onConflictDoNothing().run();
  }
  return watched;
}
