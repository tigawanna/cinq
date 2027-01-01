import type { SQLiteBindValue } from "expo-sqlite";
import type { Transaction } from "../database/database";
import type { EpisodeRow, MovieRow } from "../database/tables";
import { updateMovieStatus, updateShowStatus } from "./list-status";

/**
 * Ticking and unticking, and what that means for Trakt. Everything that changes what was watched goes
 * through here, or through `trakt/sync.ts`.
 *
 * Unticked and ticked again before a sync: Trakt still has it, so it must not be sent again. It would
 * count as a second play.
 */
const TICK = "DO UPDATE SET watched_at = excluded.watched_at, trakt = 'sent' WHERE trakt = 'removed'";

/** Only the rows, for an import: that updates the lists once, at the end. */
export const insertEpisodeTicks = (tx: Transaction, rows: readonly Omit<EpisodeRow, "trakt">[]) =>
  tx.insert("watched_episodes", rows.map((row) => ({ ...row, trakt: null })), TICK);

export const insertMovieTicks = (tx: Transaction, rows: readonly Omit<MovieRow, "trakt">[]) =>
  tx.insert("watched_movies", rows.map((row) => ({ ...row, trakt: null })), TICK);

/** Marks episodes as watched. What is marked already keeps its time. */
export async function tickEpisodes(tx: Transaction, rows: readonly Omit<EpisodeRow, "trakt">[]) {
  await insertEpisodeTicks(tx, rows);
  await updateShowStatus(tx, rows.map((row) => row.show_id), "exact");
}

export async function tickMovies(tx: Transaction, rows: readonly Omit<MovieRow, "trakt">[]) {
  await insertMovieTicks(tx, rows);
  await updateMovieStatus(tx, rows.map((row) => row.tmdb_id), "exact");
}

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
export async function untickEpisodes(tx: Transaction, showId: number, season: number, episode?: number) {
  const one = episode === undefined ? "" : " AND episode = ?";
  const params = episode === undefined ? [showId, season] : [showId, season, episode];
  await untick(tx, "watched_episodes", `show_id = ? AND season = ?${one}`, params, showId);
  await updateShowStatus(tx, [showId], "exact");
}

export async function untickMovie(tx: Transaction, id: number) {
  await untick(tx, "watched_movies", "tmdb_id = ?", [id]);
  await updateMovieStatus(tx, [id], "exact");
}
