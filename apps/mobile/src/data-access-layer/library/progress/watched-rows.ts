import { app } from "@cinq/db/jazz";
import type { MediaType } from "@cinq/tmdb";
import type { LibraryDb } from "../jazz";
import { toSeasons } from "../library";
import { toWatchlistItem } from "../lists";
import { addToList, pickList, readItemRows, write, type Transaction } from "../watchlist-rows";
import { changeSeason, unwatch } from "./season-rows";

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
    await changeSeason(tx, showId, season, (marks) => {
      if (!watched) unwatch(marks, episode);
      else if (!marks.watched.has(episode)) marks.watched.set(episode, { watched_at: Date.now(), trakt: null });
    });
    if (watched) await saveShow(tx, db.account, showId);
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
    const watched_at = Date.now();
    for (const { season, episodes } of seasons) {
      const wanted = episodes.filter(
        ({ episode, air_date }) => air_date !== null && air_date <= today && isWanted({ season, episode }),
      );
      if (wanted.length === 0) continue;
      await changeSeason(tx, showId, season, ({ watched }) => {
        for (const { episode } of wanted) if (!watched.has(episode)) watched.set(episode, { watched_at, trakt: null });
      });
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
  return write(db, (tx) =>
    changeSeason(tx, showId, season, (marks) => {
      for (const episode of [...marks.watched.keys()]) unwatch(marks, episode);
    }),
  );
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
