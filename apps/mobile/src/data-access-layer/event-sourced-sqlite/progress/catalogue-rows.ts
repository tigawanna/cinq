import { catalogueEpisodes, catalogueSeasons, catalogueTitles } from "@cinq/db/phone/private-lists";
import { resolveReleases, type MediaDetails, type MediaType, type ShowEpisodes, type TvDetails } from "@cinq/tmdb";
import { and, eq, sql } from "drizzle-orm";
import { addDays, localToday } from "@/lib/calendar-date";
import { getDisplayTitle, getReleaseDate } from "@/types/unified-media";
import type { AppDatabase } from "../open-database";
import { episodeKey, seasonKey, titleKey } from "./keys";

/** The phone's copy of what TMDB says. These tables are not synced; see the README. */

export const CATALOGUE_TABLES = ["catalogue_titles", "catalogue_seasons", "catalogue_episodes"] as const;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** SQLite takes 32,766 values per statement; an episode has 7. */
const EPISODES_PER_INSERT = 2000;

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

function storeSeasons({ db }: Pick<AppDatabase, "db">, details: TvDetails) {
  const seasons = details.seasons ?? [];
  const known = JSON.stringify(seasons.map((season) => season.season_number));
  // TMDB sometimes merges or renumbers seasons.
  for (const table of [catalogueSeasons, catalogueEpisodes]) {
    db.delete(table)
      .where(and(eq(table.show_id, details.id), sql`${table.season} NOT IN (SELECT value FROM json_each(${known}))`))
      .run();
  }
  for (const season of seasons) {
    const facts = { name: season.name, episode_count: season.episode_count, air_date: season.air_date || null };
    db.insert(catalogueSeasons)
      .values({
        key: seasonKey(details.id, season.season_number),
        show_id: details.id,
        season: season.season_number,
        ...facts,
      })
      .onConflictDoUpdate({
        target: catalogueSeasons.key,
        set: {
          ...facts,
          // Another number of episodes: the ones we have are out of date.
          loaded_at: sql`CASE WHEN ${catalogueSeasons.episode_count} = excluded.episode_count THEN ${catalogueSeasons.loaded_at} END`,
        },
      })
      .run();
  }
}

function storeSeasonEpisodes({ db }: Pick<AppDatabase, "db">, { id, seasons }: ShowEpisodes, now: number) {
  for (const { season_number: season, episodes } of seasons) {
    const inSeason = and(eq(catalogueEpisodes.show_id, id), eq(catalogueEpisodes.season, season));
    db.delete(catalogueEpisodes).where(inSeason).run();
    const rows = episodes.map((episode) => ({
      key: episodeKey(id, season, episode.episode_number),
      show_id: id,
      season,
      episode: episode.episode_number,
      name: episode.name,
      air_date: episode.air_date,
      runtime: episode.runtime,
    }));
    for (let start = 0; start < rows.length; start += EPISODES_PER_INSERT) {
      const part = rows.slice(start, start + EPISODES_PER_INSERT);
      db.insert(catalogueEpisodes).values(part).onConflictDoNothing().run();
    }
    db.update(catalogueSeasons)
      .set({ loaded_at: now })
      .where(eq(catalogueSeasons.key, seasonKey(id, season)))
      .run();
  }
}

/** Saves what TMDB said about a title, with the episodes that were fetched along with it. */
export async function storeTitle({
  db: { db, events, announceTables },
  details,
  episodes,
  region,
  now = Date.now(),
}: {
  db: AppDatabase;
  details: MediaDetails;
  episodes?: ShowEpisodes;
  region: string;
  now?: number;
}) {
  const releases = details.media_type === "movie" ? resolveReleases(details.release_dates?.results ?? [], region) : null;
  const facts = {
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
  const { id, media_type } = details;
  await events.transaction(() => {
    db.insert(catalogueTitles)
      .values({ key: titleKey(media_type, id), id, media_type, ...facts })
      .onConflictDoUpdate({ target: catalogueTitles.key, set: facts })
      .run();
    if (details.media_type === "tv") storeSeasons({ db }, details);
    if (episodes) storeSeasonEpisodes({ db }, episodes, now);
  });
  announceTables(CATALOGUE_TABLES);
}

export async function storeEpisodes({ db, episodes, now = Date.now() }: { db: AppDatabase; episodes: ShowEpisodes; now?: number }) {
  await db.events.transaction(() => storeSeasonEpisodes(db, episodes, now));
  db.announceTables(CATALOGUE_TABLES);
}

/**
 * Which seasons of a show to fetch: those that are not here yet, that have another number of
 * episodes than TMDB says, or that have an episode without a date or from the last two weeks
 * on. Nothing changes any more in the others. Specials load when someone opens them.
 */
export function readSeasonsToLoad({ db }: Pick<AppDatabase, "db">, details: TvDetails, today: string): number[] {
  const seasons = (details.seasons ?? []).map((season) => [season.season_number, season.episode_count]);
  return db
    .all<{ season: number }>(sql`
      WITH known AS (
        SELECT json_extract(value, '$[0]') AS season, json_extract(value, '$[1]') AS episode_count
        FROM json_each(${JSON.stringify(seasons)})
      )
      SELECT known.season AS season FROM known
      LEFT JOIN catalogue_seasons s ON s.show_id = ${details.id} AND s.season = known.season
      WHERE known.season > 0 AND known.episode_count > 0 AND (
        s.loaded_at IS NULL
        OR known.episode_count <> s.episode_count
        OR EXISTS (
          SELECT 1 FROM catalogue_episodes e
          WHERE e.show_id = ${details.id} AND e.season = known.season
            AND (e.air_date IS NULL OR e.air_date >= ${addDays(today, -14)})
        )
      )
      ORDER BY known.season`)
    .map((row) => row.season);
}

export interface TitleRef {
  media_type: MediaType;
  id: number;
}

/** Saved titles whose dates or episodes are missing, old, or for another country. New ones first. */
export function readTitlesToRefresh(
  { db }: Pick<AppDatabase, "db">,
  { region, now = Date.now() }: { region: string; now?: number },
): TitleRef[] {
  return db.all<TitleRef>(sql`
    SELECT i.media_type AS media_type, i.id AS id
    FROM watchlist_items i
    LEFT JOIN catalogue_titles c ON c.key = i.media_type || ':' || i.id
    WHERE c.key IS NULL OR c.refresh_after <= ${now} OR (c.media_type = 'movie' AND c.region <> ${region})
      OR (c.media_type = 'tv' AND EXISTS (
        SELECT 1 FROM catalogue_seasons s
        WHERE s.show_id = c.id AND s.season > 0 AND s.episode_count > 0 AND s.loaded_at IS NULL
      ))
    GROUP BY i.media_type, i.id
    ORDER BY c.key IS NULL DESC, max(i.added_at) DESC`);
}

/** Makes every saved title that can still change due, for pull-to-refresh. */
export function expireTitles({ db }: Pick<AppDatabase, "db">, now = Date.now()) {
  // More than a week from now means that nothing is expected to change.
  db.run(sql`UPDATE catalogue_titles SET refresh_after = ${now} WHERE refresh_after < ${now + 7 * DAY}`);
}

/** For a title TMDB doesn't have any more. What we know about it stays. */
export function postponeRefresh({ db }: Pick<AppDatabase, "db">, { media_type, id }: TitleRef, now = Date.now()) {
  db.run(sql`
    UPDATE catalogue_titles SET refresh_after = ${now + 7 * DAY} WHERE key = ${titleKey(media_type, id)}`);
}

/** Forgets titles that were only looked at, a month ago. */
export async function pruneCatalogue({ db, events }: Pick<AppDatabase, "db" | "events">, now = Date.now()) {
  await events.transaction(() => {
    db.run(sql`
      DELETE FROM catalogue_titles
      WHERE refreshed_at < ${now - 30 * DAY}
        AND NOT EXISTS (
          SELECT 1 FROM watchlist_items i WHERE i.media_type = catalogue_titles.media_type AND i.id = catalogue_titles.id
        )`);
    for (const table of [catalogueSeasons, catalogueEpisodes]) {
      db.run(sql`
        DELETE FROM ${table} WHERE show_id NOT IN (SELECT id FROM catalogue_titles WHERE media_type = 'tv')`);
    }
  });
}
