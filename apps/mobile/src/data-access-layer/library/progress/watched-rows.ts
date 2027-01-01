import type { MediaType } from "@cinq/tmdb";
import type { LibraryDb, Transaction } from "../database/database";
import { toWatchlistItem } from "../lists";
import { addToList, isInAList, pickList } from "../watchlist-rows";
import { tickEpisodes, tickMovies, untickEpisodes, untickMovie } from "./ticks";

/** What the user did with a title. Each function is one transaction. */

/** Watching a show is following it: without this it would never appear in the watchlist. */
async function saveShow(tx: Transaction, showId: number) {
  if (await isInAList(tx, "tv", showId)) return;
  const [show] = await tx.rows("catalogue_titles", "WHERE media_type = 'tv' AND tmdb_id = ?", [showId]);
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
  await addToList(tx, toWatchlistItem(media, await pickList(tx)));
}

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
  return db.write(async (tx) => {
    if (!watched) return untickEpisodes(tx, showId, season, episode);
    await tickEpisodes(tx, [{ show_id: showId, season, episode, watched_at: Date.now() }]);
    await saveShow(tx, showId);
  });
}

/** Marks what is out and matches. */
function markAired(
  db: LibraryDb,
  showId: number,
  today: string,
  isWanted: (episode: { season: number; episode: number }) => boolean,
) {
  return db.write(async (tx) => {
    const watched_at = Date.now();
    const rows = (await tx.rows("catalogue_seasons", "WHERE show_id = ?", [showId])).flatMap(({ season, episodes }) =>
      episodes
        .filter(({ episode, air_date }) => air_date !== null && air_date <= today && isWanted({ season, episode }))
        .map(({ episode }) => ({ show_id: showId, season, episode, watched_at })),
    );
    await tickEpisodes(tx, rows);
    await saveShow(tx, showId);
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
  return db.write((tx) => untickEpisodes(tx, showId, season));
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
  return db.write(async (tx) => {
    if (watched) await tickMovies(tx, [{ tmdb_id: id, watched_at: Date.now() }]);
    else await untickMovie(tx, id);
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
  return db.write(async (tx) => {
    if (muted) await tx.insert("muted_titles", [{ media_type: type, tmdb_id: id, muted_at: Date.now() }]);
    else await tx.run("muted_titles", "DELETE FROM muted_titles WHERE media_type = ? AND tmdb_id = ?", [type, id]);
  });
}
