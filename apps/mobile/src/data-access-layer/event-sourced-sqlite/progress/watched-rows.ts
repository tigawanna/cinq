import {
  catalogueTitles,
  mutedTitles,
  watchedEpisodes,
  watchedMovies,
  watchlistItems,
} from "@cinq/db/phone/private-lists";
import type { MediaType } from "@cinq/tmdb";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { DEFAULT_LIST_ID } from "../../event-sourced/rows/watchlist-rows";
import type { SqliteDb } from "../database";
import { toWatchlistItem } from "../to-watchlist-item";
import { episodeKey, titleKey } from "./keys";

/** What the user did with a title. Each function is one SQLite transaction. */

/** Watching a show is following it: without this it would never appear in the watchlist. */
function saveShow({ db }: Pick<SqliteDb, "db">, showId: number) {
  const [saved] = db
    .select({ key: watchlistItems.key })
    .from(watchlistItems)
    .where(and(eq(watchlistItems.media_type, "tv"), eq(watchlistItems.id, showId)))
    .limit(1)
    .all();
  if (saved) return;
  const [show] = db
    .select()
    .from(catalogueTitles)
    .where(eq(catalogueTitles.key, titleKey("tv", showId)))
    .all();
  if (!show) return;
  const media = {
    id: showId,
    media_type: "tv" as const,
    name: show.title,
    poster_path: show.poster_path,
    backdrop_path: show.backdrop_path,
    first_air_date: show.first_date ?? undefined,
    vote_average: show.vote_average ?? undefined,
  };
  db.insert(watchlistItems).values(toWatchlistItem(media, DEFAULT_LIST_ID)).onConflictDoNothing().run();
}

interface EpisodeRef {
  showId: number;
  season: number;
  episode: number;
}

/** Marks one episode, also one that isn't out yet: TMDB's date can be wrong. */
export async function setEpisodeWatched({
  db: { db, events },
  showId,
  season,
  episode,
  watched,
}: EpisodeRef & { db: SqliteDb; watched: boolean }) {
  const key = episodeKey(showId, season, episode);
  await events.transaction(() => {
    if (!watched) {
      db.delete(watchedEpisodes).where(eq(watchedEpisodes.key, key)).run();
      return;
    }
    const row = { key, show_id: showId, season, episode, watched_at: Date.now() };
    db.insert(watchedEpisodes).values(row).onConflictDoNothing().run();
    saveShow({ db }, showId);
  });
}

/** Marks what is out and matches. One statement, however many episodes. */
async function markAired({ db, events }: SqliteDb, showId: number, today: string, which: SQL) {
  await events.transaction(() => {
    db.run(sql`
      INSERT INTO watched_episodes (key, show_id, season, episode, watched_at)
      SELECT key, show_id, season, episode, ${Date.now()} FROM catalogue_episodes
      WHERE show_id = ${showId} AND air_date <= ${today} AND ${which}
      ON CONFLICT DO NOTHING`);
    saveShow({ db }, showId);
  });
}

/** Marks every episode of the season that is out, or clears the season. */
export async function setSeasonWatched({
  db,
  showId,
  season,
  today,
  watched,
}: {
  db: SqliteDb;
  showId: number;
  season: number;
  today: string;
  watched: boolean;
}) {
  if (watched) return markAired(db, showId, today, sql`season = ${season}`);
  await db.events.transaction(() => {
    db.db
      .delete(watchedEpisodes)
      .where(and(eq(watchedEpisodes.show_id, showId), eq(watchedEpisodes.season, season)))
      .run();
  });
}

/** Marks this episode and every earlier one that is out. Specials are left alone. */
export async function setWatchedUpTo({
  db,
  showId,
  season,
  episode,
  today,
}: EpisodeRef & { db: SqliteDb; today: string }) {
  await markAired(db, showId, today, sql`season > 0 AND (season, episode) <= (${season}, ${episode})`);
}

export async function setMovieWatched({
  db: { db, events },
  id,
  watched,
}: {
  db: SqliteDb;
  id: number;
  watched: boolean;
}) {
  const key = titleKey("movie", id);
  await events.transaction(() => {
    if (watched) {
      db.insert(watchedMovies).values({ key, id, watched_at: Date.now() }).onConflictDoNothing().run();
    } else {
      db.delete(watchedMovies).where(eq(watchedMovies.key, key)).run();
    }
  });
}

/** Turns the release alerts of one title off or on again. */
export async function setTitleMuted({
  db: { db, events },
  type,
  id,
  muted,
}: {
  db: SqliteDb;
  type: MediaType;
  id: number;
  muted: boolean;
}) {
  const key = titleKey(type, id);
  await events.transaction(() => {
    if (muted) {
      db.insert(mutedTitles).values({ key, id, media_type: type, muted_at: Date.now() }).onConflictDoNothing().run();
    } else {
      db.delete(mutedTitles).where(eq(mutedTitles.key, key)).run();
    }
  });
}
