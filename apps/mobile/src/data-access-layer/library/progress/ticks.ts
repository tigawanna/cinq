import type { SQLiteBindValue } from "expo-sqlite";
import type { Transaction } from "../database/database";
import type { EpisodeRow, MovieRow } from "../database/tables";

/**
 * Ticking and unticking, and what that means for Trakt. Everything that changes what was watched goes
 * through here, or through `trakt/sync.ts`.
 *
 * Unticked and ticked again before a sync: Trakt still has it, so it must not be sent again. It would
 * count as a second play.
 */
const TICK = "DO UPDATE SET watched_at = excluded.watched_at, trakt = 'sent' WHERE trakt = 'removed'";

/** Marks episodes as watched. What is marked already keeps its time. */
export const tickEpisodes = (tx: Transaction, rows: readonly Omit<EpisodeRow, "trakt">[]) =>
  tx.insert("watched_episodes", rows.map((row) => ({ ...row, trakt: null })), TICK);

export const tickMovies = (tx: Transaction, rows: readonly Omit<MovieRow, "trakt">[]) =>
  tx.insert("watched_movies", rows.map((row) => ({ ...row, trakt: null })), TICK);

/** What Trakt doesn't know is gone at once. The rest waits until it is removed there too. */
async function untick(
  tx: Transaction,
  table: "watched_episodes" | "watched_movies",
  where: string,
  params: SQLiteBindValue[],
  showId?: number,
) {
  await tx.run(table, `DELETE FROM ${table} WHERE ${where} AND trakt IS NULL`, params, showId);
  await tx.run(table, `UPDATE ${table} SET trakt = 'removed' WHERE ${where} AND trakt <> 'removed'`, params, showId);
}

/** Without `episode`: the whole season. */
export const untickEpisodes = (tx: Transaction, showId: number, season: number, episode?: number) =>
  episode === undefined
    ? untick(tx, "watched_episodes", "show_id = ? AND season = ?", [showId, season], showId)
    : untick(tx, "watched_episodes", "show_id = ? AND season = ? AND episode = ?", [showId, season, episode], showId);

export const untickMovie = (tx: Transaction, id: number) => untick(tx, "watched_movies", "tmdb_id = ?", [id]);
