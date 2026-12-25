import { app } from "@cinq/db/jazz";
import type { MediaType } from "@cinq/tmdb";
import type { LibraryDb } from "../jazz";
import { toSeasons, toWatchedEpisodes, type RowsOf } from "../library";
import { toWatchlistItem } from "../lists";
import { addToList, pickList, readItemRows, write, type Transaction } from "../watchlist-rows";
import { episodeKey } from "./keys";

/** What the user did with a title. Each function is one transaction. */

/** Watching a show is following it: without this it would never appear in the watchlist. */
async function saveShow(tx: Transaction, account: string, showId: number) {
  if ((await readItemRows(tx, account, "tv", showId)).length > 0) return;
  const show = await tx.one(app.catalogue_titles.where({ media_type: "tv", tmdb_id: showId }));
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
  await addToList(tx, account, toWatchlistItem(media, await pickList(tx, account)));
}

/** A row that Trakt has stays until it is removed there too, see `trakt/sync.ts`. */
function unwatchEpisodes(tx: Transaction, rows: RowsOf<typeof app.watched_episodes>) {
  for (const { id, trakt } of rows) {
    if (trakt === null) tx.delete(app.watched_episodes, id);
    else if (trakt !== "removed") tx.update(app.watched_episodes, id, { trakt: "removed" });
  }
}

const isWatched = (row: { trakt: string | null }) => row.trakt !== "removed";

interface EpisodeRef {
  showId: number;
  season: number;
  episode: number;
}

/** Marks one episode, also one that isn't out yet: TMDB's date can be wrong. */
export function setEpisodeWatched({
  db,
  showId,
  season,
  episode,
  watched,
}: EpisodeRef & { db: LibraryDb; watched: boolean }) {
  return write(db, async (tx) => {
    const rows = await tx.all(app.watched_episodes.where({ show_id: showId, season, episode }));
    if (!watched) return unwatchEpisodes(tx, rows);
    if (!rows.some(isWatched)) tx.insert(app.watched_episodes, { show_id: showId, season, episode, watched_at: new Date() });
    await saveShow(tx, db.account, showId);
  });
}

/** Marks what is out and matches. */
function markAired(
  db: LibraryDb,
  showId: number,
  today: string,
  isWanted: (episode: { season: number; episode: number }) => boolean,
) {
  return write(db, async (tx) => {
    const seasons = toSeasons(await tx.all(app.catalogue_seasons.where({ show_id: showId }))).get(showId) ?? [];
    const watched = toWatchedEpisodes(await tx.all(app.watched_episodes.where({ show_id: showId }))).get(showId);
    const watched_at = new Date();
    for (const { season, episodes } of seasons) {
      for (const { episode, air_date } of episodes) {
        if (air_date === null || air_date > today || !isWanted({ season, episode })) continue;
        if (watched?.has(episodeKey(showId, season, episode))) continue;
        tx.insert(app.watched_episodes, { show_id: showId, season, episode, watched_at });
      }
    }
    await saveShow(tx, db.account, showId);
  });
}

/** Marks every episode of the season that is out, or clears the season. */
export function setSeasonWatched({
  db,
  showId,
  season,
  today,
  watched,
}: {
  db: LibraryDb;
  showId: number;
  season: number;
  today: string;
  watched: boolean;
}) {
  if (watched) return markAired(db, showId, today, (row) => row.season === season);
  return write(db, async (tx) => {
    unwatchEpisodes(tx, await tx.all(app.watched_episodes.where({ show_id: showId, season })));
  });
}

/** Marks this episode and every earlier one that is out. Specials are left alone. */
export function setWatchedUpTo({
  db,
  showId,
  season,
  episode,
  today,
}: EpisodeRef & { db: LibraryDb; today: string }) {
  return markAired(
    db,
    showId,
    today,
    (row) => row.season > 0 && (row.season < season || (row.season === season && row.episode <= episode)),
  );
}

export function setMovieWatched({ db, id, watched }: { db: LibraryDb; id: number; watched: boolean }) {
  return write(db, async (tx) => {
    const rows = await tx.all(app.watched_movies.where({ tmdb_id: id }));
    if (watched) {
      if (!rows.some(isWatched)) tx.insert(app.watched_movies, { tmdb_id: id, watched_at: new Date() });
      return;
    }
    for (const row of rows) {
      if (row.trakt === null) tx.delete(app.watched_movies, row.id);
      else if (isWatched(row)) tx.update(app.watched_movies, row.id, { trakt: "removed" });
    }
  });
}

/** Turns the release alerts of one title off or on again. */
export function setTitleMuted({
  db,
  type,
  id,
  muted,
}: {
  db: LibraryDb;
  type: MediaType;
  id: number;
  muted: boolean;
}) {
  return write(db, async (tx) => {
    const rows = await tx.all(app.muted_titles.where({ media_type: type, tmdb_id: id }));
    if (!muted) for (const row of rows) tx.delete(app.muted_titles, row.id);
    else if (rows.length === 0) tx.insert(app.muted_titles, { media_type: type, tmdb_id: id, muted_at: new Date() });
  });
}
