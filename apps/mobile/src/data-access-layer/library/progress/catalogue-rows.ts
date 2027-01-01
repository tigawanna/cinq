import {
  resolveReleases,
  type MediaDetails,
  type MediaType,
  type ShowEpisodes,
  type TvDetails,
} from "@cinq/tmdb";
import { addDays, localToday } from "@/lib/calendar-date";
import { getDisplayTitle, getReleaseDate } from "@/types/unified-media";
import type { LibraryDb, Transaction } from "../database/database";
import type { CatalogueSeason, CatalogueTitle } from "../database/tables";
import { toItems, toTitles } from "../library";
import { isInAList } from "../watchlist-rows";
import { isInTheMiddle, TWO_YEARS } from "./following";
import { titleKey } from "./keys";
import { updateShowStatus } from "./list-status";
import { missingSeasons } from "./progress-rows";
import { isOnlyAName, readTrackedRefs, type TrackedRef } from "./tracked-rows";

/** What TMDB says about titles, next to what the user did with them. */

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

const toEpisodes = (episodes: ShowEpisodes["seasons"][number]["episodes"]): CatalogueSeason["episodes"] =>
  episodes.map(({ episode_number, name, air_date, runtime }) => ({ episode: episode_number, name, air_date, runtime }));

/** The same content, whatever the order of the fields. */
const isSame = (row: CatalogueSeason, facts: CatalogueSeason) =>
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
  const known = new Map(
    (await tx.rows("catalogue_seasons", "WHERE show_id = ? ORDER BY season", [showId])).map((row) => [row.season, row]),
  );
  // TMDB sometimes merges or renumbers seasons.
  for (const season of known.keys()) {
    if (!listed || listed.some((row) => row.season_number === season)) continue;
    known.delete(season);
    const params = [showId, season];
    await tx.run("catalogue_seasons", "DELETE FROM catalogue_seasons WHERE show_id = ? AND season = ?", params, showId);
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

  const changed: CatalogueSeason[] = [];
  for (const season of seasons) {
    const row = known.get(season.season);
    const fresh = loaded.get(season.season);
    const facts: CatalogueSeason = {
      show_id: showId,
      ...season,
      // Another number of episodes: the ones we have are out of date.
      is_loaded: fresh !== undefined || (row?.is_loaded === true && row.episode_count === season.episode_count),
      episodes: fresh ?? row?.episodes ?? [],
    };
    if (!row || !isSame(row, facts)) changed.push(facts);
  }
  await tx.put("catalogue_seasons", changed);
  // Watched before we knew its episodes, for example by an import.
  if (changed.length > 0) await updateShowStatus(tx, [showId], "raise");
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
  const facts: CatalogueTitle = {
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
    refreshed_at: now,
    refresh_after: refreshAfter(details, now),
  };
  return db.write(async (tx) => {
    await tx.put("catalogue_titles", [facts]);
    // Titles from Trakt come without these.
    if (facts.poster_path) {
      await tx.run(
        "list_items",
        `UPDATE list_items SET poster_path = ?, backdrop_path = ?, vote_average = ?, release_date = ?
         WHERE media_type = ? AND tmdb_id = ? AND poster_path IS NULL`,
        [facts.poster_path, facts.backdrop_path, facts.vote_average, facts.first_date, facts.media_type, facts.tmdb_id],
      );
    }
    if (details.media_type === "tv") await storeSeasons(tx, details.id, { listed: details.seasons ?? [], episodes });
  });
}

export const storeEpisodes = ({ db, episodes }: { db: LibraryDb; episodes: ShowEpisodes }) =>
  db.write((tx) => storeSeasons(tx, episodes.id, { episodes }));

/** The seasons of a show that TMDB listed before. */
export const readKnownSeasons = (db: LibraryDb, showId: number) =>
  db.rows("catalogue_seasons", "WHERE show_id = ? ORDER BY season", [showId]);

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

/** Whether its episodes belong on this phone: it is in a list, or you are in the middle of it. */
export async function needsEpisodes(db: LibraryDb, details: TvDetails): Promise<boolean> {
  if (await isInAList(db, "tv", details.id)) return true;
  const watched = await db.rows("watched_episodes", "WHERE show_id = ? AND trakt IS NOT 'removed'", [details.id]);
  const seasons = (details.seasons ?? []).map(({ season_number: season, episode_count, air_date }) => ({
    season,
    episode_count,
    air_date: air_date || null,
  }));
  return watched.length > 0 && isInTheMiddle({ watched, seasons, status: details.status });
}

/**
 * Titles to ask TMDB about. First those in your lists whose dates or episodes are missing, old, or for another
 * country. Then what you watched outside them, the last one first: a movie once, a show as long as more can come.
 */
export async function readTitlesToRefresh(
  db: LibraryDb,
  { region, now = Date.now() }: { region: string; now?: number },
): Promise<TitleRef[]> {
  const [items, titleRows, unloaded, tracked] = await Promise.all([
    db.rows("list_items"),
    db.rows("catalogue_titles"),
    db.rows("catalogue_seasons", "WHERE is_loaded = 0"),
    readTrackedRefs(db),
  ]);
  const titles = toTitles(titleRows);
  const incomplete = new Set(missingSeasons(unloaded).map((season) => season.show_id));
  const saved = new Map<string, TitleRef>();
  for (const { media_type, id } of toItems(items)) saved.set(titleKey(media_type, id), { media_type, id });

  const isDue = ([key, { media_type, id }]: [string, TitleRef]) => {
    const facts = titles.get(key);
    if (!facts || facts.refresh_after <= now) return true;
    return media_type === "movie" ? facts.region !== region : incomplete.has(id);
  };
  const known = new Map(titleRows.map((row) => [titleKey(row.media_type, row.tmdb_id), row]));
  const isTrackedDue = ({ media_type, id, watched_at }: TrackedRef) => {
    const facts = known.get(titleKey(media_type, id));
    if (!facts) return true;
    if (facts.refresh_after > now) return false;
    if (isOnlyAName(facts)) return true;
    // Once a month is enough for what you watched long ago.
    return media_type === "tv" && (watched_at > now - TWO_YEARS || facts.refreshed_at <= now - 30 * DAY);
  };
  const newFirst = (refs: TitleRef[]) => {
    const isKnown = ({ media_type, id }: TitleRef) => Number(titles.has(titleKey(media_type, id)));
    return refs.sort((a, b) => isKnown(a) - isKnown(b));
  };
  // Both are newest first, and sorting keeps that.
  return [
    ...newFirst([...saved].filter(isDue).map(([, title]) => title)),
    ...newFirst(
      tracked
        .filter((ref) => !saved.has(titleKey(ref.media_type, ref.id)) && isTrackedDue(ref))
        .map(({ media_type, id }) => ({ media_type, id })),
    ),
  ];
}

/** Makes every saved title that can still change due, for pull-to-refresh. */
export function expireTitles(db: LibraryDb, now = Date.now()) {
  return db.write((tx) =>
    // More than a week from now means that nothing is expected to change.
    tx.run("catalogue_titles", "UPDATE catalogue_titles SET refresh_after = ? WHERE refresh_after < ?", [now, now + 7 * DAY]),
  );
}

/** For a title TMDB doesn't have any more. What we know about it stays. */
export function postponeRefresh(db: LibraryDb, { media_type, id }: TitleRef, now = Date.now()) {
  return db.write((tx) =>
    tx.run(
      "catalogue_titles",
      "UPDATE catalogue_titles SET refresh_after = ? WHERE media_type = ? AND tmdb_id = ?",
      [now + 7 * DAY, media_type, id],
    ),
  );
}

/** Forgets titles that were only looked at, a month ago. Not those in a list, or that were watched. */
export function pruneCatalogue(db: LibraryDb, now = Date.now()) {
  return db.write(async (tx) => {
    const forgotten = await tx.run(
      "catalogue_titles",
      `DELETE FROM catalogue_titles WHERE refreshed_at < ? AND NOT EXISTS (
         SELECT 1 FROM list_items i WHERE i.media_type = catalogue_titles.media_type AND i.tmdb_id = catalogue_titles.tmdb_id)
       AND NOT iif(media_type = 'tv',
         EXISTS (SELECT 1 FROM watched_episodes w WHERE w.show_id = catalogue_titles.tmdb_id),
         EXISTS (SELECT 1 FROM watched_movies w WHERE w.tmdb_id = catalogue_titles.tmdb_id))`,
      [now - 30 * DAY],
    );
    if (forgotten === 0) return;
    await tx.run(
      "catalogue_seasons",
      "DELETE FROM catalogue_seasons WHERE show_id NOT IN (SELECT tmdb_id FROM catalogue_titles WHERE media_type = 'tv')",
    );
  });
}
