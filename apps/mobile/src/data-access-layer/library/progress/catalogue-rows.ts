import { app, type CatalogueSeason } from "@cinq/db/jazz";
import {
  resolveReleases,
  type MediaDetails,
  type MediaType,
  type ShowEpisodes,
  type TvDetails,
} from "@cinq/tmdb";
import { addDays, localToday } from "@/lib/calendar-date";
import { getDisplayTitle, getReleaseDate } from "@/types/unified-media";
import type { LibraryDb } from "../jazz";
import { ownLists, toListsAndItems, toTitles } from "../library";
import { readItemRows, write, type Transaction } from "../watchlist-rows";
import { titleKey } from "./keys";
import { missingSeasons } from "./progress-rows";

/** What TMDB says about titles, kept in Jazz next to what the user did with them. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** When to ask TMDB again: daily while dates can still change, monthly once they can't. */
export function refreshAfter(details: MediaDetails, now: number): number {
  const today = localToday(new Date(now));
  if (details.media_type === "tv") {
    const isOver = details.status === "Ended" || details.status === "Canceled";
    if (isOver) return now + 30 * DAY;
    // Nothing is planned, so a new season is news that can wait a little.
    return now + (details.next_episode_to_air ? 20 * HOUR : 3 * DAY);
  }
  // A digital date often comes months after the release, and rarely after a year.
  const released = getReleaseDate(details);
  const isOld = released !== undefined && released < addDays(today, -365);
  return now + (isOld ? 30 * DAY : 20 * HOUR);
}

type SeasonFacts = Omit<CatalogueSeason, "id">;

const toEpisodes = (episodes: ShowEpisodes["seasons"][number]["episodes"]): CatalogueSeason["episodes"] =>
  episodes.map(({ episode_number, name, air_date, runtime }) => ({ episode: episode_number, name, air_date, runtime }));

/** The same content, whatever the order of the fields. */
const isSame = (row: CatalogueSeason, facts: SeasonFacts) =>
  row.name === facts.name &&
  row.episode_count === facts.episode_count &&
  row.air_date === facts.air_date &&
  row.is_loaded === facts.is_loaded &&
  row.episodes.length === facts.episodes.length &&
  row.episodes.every((episode, index) => {
    const other = facts.episodes[index];
    return (
      episode.episode === other?.episode &&
      episode.name === other.name &&
      episode.air_date === other.air_date &&
      episode.runtime === other.runtime
    );
  });

/** Writes only the seasons that changed. Without `listed` it only brings episodes to seasons that are here. */
async function storeSeasons(
  tx: Transaction,
  showId: number,
  { listed, episodes }: { listed?: NonNullable<TvDetails["seasons"]>; episodes?: ShowEpisodes },
) {
  const known = new Map<number, CatalogueSeason>();
  for (const row of await tx.all(app.catalogue_seasons.where({ show_id: showId }))) {
    // TMDB sometimes merges or renumbers seasons.
    const isListed = !listed || listed.some((season) => season.season_number === row.season);
    if (isListed && !known.has(row.season)) known.set(row.season, row);
    else tx.delete(app.catalogue_seasons, row.id);
  }
  const loaded = new Map(episodes?.seasons.map((season) => [season.season_number, toEpisodes(season.episodes)]));
  const seasons = listed
    ? listed.map(({ season_number: season, name, episode_count, air_date }) => ({
        season,
        name,
        episode_count,
        air_date: air_date || null,
      }))
    : [...known.values()].map(({ season, name, episode_count, air_date }) => ({ season, name, episode_count, air_date }));

  for (const season of seasons) {
    const row = known.get(season.season);
    const fresh = loaded.get(season.season);
    const facts: SeasonFacts = {
      show_id: showId,
      ...season,
      // Another number of episodes: the ones we have are out of date.
      is_loaded: fresh !== undefined || (row?.is_loaded === true && row.episode_count === season.episode_count),
      episodes: fresh ?? row?.episodes ?? [],
    };
    if (!row) tx.insert(app.catalogue_seasons, facts);
    else if (!isSame(row, facts)) tx.update(app.catalogue_seasons, row.id, facts);
  }
}

/** Saves what TMDB said about a title, with the episodes that were fetched along with it. */
export function storeTitle({
  db,
  details,
  episodes,
  region,
  now = Date.now(),
}: {
  db: LibraryDb;
  details: MediaDetails;
  episodes?: ShowEpisodes;
  region: string;
  now?: number;
}) {
  const releases = details.media_type === "movie" ? resolveReleases(details.release_dates?.results ?? [], region) : null;
  const facts = {
    tmdb_id: details.id,
    media_type: details.media_type,
    title: getDisplayTitle(details),
    poster_path: details.poster_path,
    backdrop_path: details.backdrop_path,
    vote_average: details.vote_average,
    status: details.status ?? null,
    first_date: getReleaseDate(details) ?? null,
    theatrical_date: releases?.theatrical?.date ?? null,
    theatrical_country: releases?.theatrical?.country ?? null,
    digital_date: releases?.digital?.date ?? null,
    digital_country: releases?.digital?.country ?? null,
    region,
    refreshed_at: new Date(now),
    refresh_after: new Date(refreshAfter(details, now)),
  };
  return write(db, async (tx) => {
    const { media_type, id: tmdb_id } = details;
    const [row, ...others] = await tx.all(app.catalogue_titles.where({ media_type, tmdb_id }));
    if (row) tx.update(app.catalogue_titles, row.id, facts);
    else tx.insert(app.catalogue_titles, facts);
    for (const other of others) tx.delete(app.catalogue_titles, other.id);
    // Titles from Trakt come without these.
    const { poster_path, backdrop_path, vote_average } = facts;
    for (const item of poster_path ? await readItemRows(tx, db.account, media_type, tmdb_id) : []) {
      if (item.poster_path) continue;
      const release_date = facts.first_date;
      tx.update(app.watchlist_items, item.id, { poster_path, backdrop_path, vote_average, release_date });
    }
    if (details.media_type === "tv") await storeSeasons(tx, details.id, { listed: details.seasons ?? [], episodes });
  });
}

export const storeEpisodes = ({ db, episodes }: { db: LibraryDb; episodes: ShowEpisodes }) =>
  write(db, (tx) => storeSeasons(tx, episodes.id, { episodes }));

/** The seasons of a show that TMDB listed before. */
export const readKnownSeasons = ({ db }: LibraryDb, showId: number) =>
  db.all(app.catalogue_seasons.where({ show_id: showId }));

/**
 * Which seasons of a show to fetch: those that are not here yet, that have another number of
 * episodes than TMDB says, or that have an episode without a date or from the last two weeks
 * on. Nothing changes any more in the others. Specials load when someone opens them.
 */
export async function readSeasonsToLoad(db: LibraryDb, details: TvDetails, today: string): Promise<number[]> {
  const known = new Map((await readKnownSeasons(db, details.id)).map((row) => [row.season, row]));
  const recently = addDays(today, -14);
  return (details.seasons ?? [])
    .filter(({ season_number, episode_count }) => {
      if (season_number === 0 || episode_count === 0) return false;
      const row = known.get(season_number);
      if (!row?.is_loaded || row.episode_count !== episode_count) return true;
      return row.episodes.some(({ air_date }) => air_date === null || air_date >= recently);
    })
    .map((season) => season.season_number)
    .sort((a, b) => a - b);
}

export interface TitleRef {
  media_type: MediaType;
  id: number;
}

export const isSaved = async ({ db, account }: LibraryDb, { media_type, id }: TitleRef) =>
  (await readItemRows(db, account, media_type, id)).length > 0;

/** Saved titles whose dates or episodes are missing, old, or for another country. New ones first. */
export async function readTitlesToRefresh(
  { db, account }: LibraryDb,
  { region, now = Date.now() }: { region: string; now?: number },
): Promise<TitleRef[]> {
  const [lists, titleRows, unloaded] = await Promise.all([
    db.all(ownLists(account)),
    db.all(app.catalogue_titles),
    db.all(app.catalogue_seasons.where({ is_loaded: false })),
  ]);
  const titles = toTitles(titleRows);
  const incomplete = new Set(missingSeasons(unloaded).map((season) => season.show_id));
  const saved = new Map<string, TitleRef>();
  for (const { media_type, id } of toListsAndItems(lists).items) saved.set(titleKey(media_type, id), { media_type, id });

  const isDue = ([key, { media_type, id }]: [string, TitleRef]) => {
    const facts = titles.get(key);
    if (!facts || facts.refresh_after.getTime() <= now) return true;
    return media_type === "movie" ? facts.region !== region : incomplete.has(id);
  };
  // `items` are newest first, and sorting keeps that.
  return [...saved]
    .filter(isDue)
    .sort(([a], [b]) => Number(titles.has(a)) - Number(titles.has(b)))
    .map(([, title]) => title);
}

/** Makes every saved title that can still change due, for pull-to-refresh. */
export function expireTitles(db: LibraryDb, now = Date.now()) {
  return write(db, async (tx) => {
    // More than a week from now means that nothing is expected to change.
    const soon = app.catalogue_titles.where({ refresh_after: { lt: new Date(now + 7 * DAY) } });
    for (const row of await tx.all(soon)) tx.update(app.catalogue_titles, row.id, { refresh_after: new Date(now) });
  });
}

/** For a title TMDB doesn't have any more. What we know about it stays. */
export function postponeRefresh(db: LibraryDb, { media_type, id }: TitleRef, now = Date.now()) {
  return write(db, async (tx) => {
    const rows = await tx.all(app.catalogue_titles.where({ media_type, tmdb_id: id }));
    for (const row of rows) tx.update(app.catalogue_titles, row.id, { refresh_after: new Date(now + 7 * DAY) });
  });
}

/** Forgets titles that were only looked at, a month ago. */
export async function pruneCatalogue(db: LibraryDb, now = Date.now()) {
  const old = app.catalogue_titles.where({ refreshed_at: { lt: new Date(now - 30 * DAY) } });
  // Most of the time there is nothing to do.
  if (!(await db.db.one(old))) return;
  await write(db, async (tx) => {
    for (const { id, media_type, tmdb_id } of await tx.all(old)) {
      if ((await readItemRows(tx, db.account, media_type, tmdb_id)).length > 0) continue;
      tx.delete(app.catalogue_titles, id);
      if (media_type === "movie") continue;
      const seasons = await tx.all(app.catalogue_seasons.where({ show_id: tmdb_id }));
      for (const season of seasons) tx.delete(app.catalogue_seasons, season.id);
    }
  });
}
