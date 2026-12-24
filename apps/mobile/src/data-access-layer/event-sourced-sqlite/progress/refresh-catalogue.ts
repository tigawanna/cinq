import { MAX_SEASONS_PER_REQUEST, type MediaDetails, type ShowEpisodes, type TvDetails } from "@cinq/tmdb";
import { sql } from "drizzle-orm";
import { ApiError } from "@/data-access-layer/api/errors";
import { fetchDetails, fetchEpisodes } from "@/data-access-layer/tmdb/api";
import { localToday } from "@/lib/calendar-date";
import { currentRegion, dataSourceReady, useDataSource } from "@/store/data-source-store";
import type { AppDatabase } from "../open-database";
import {
  expireTitles,
  postponeRefresh,
  pruneCatalogue,
  readSeasonsToLoad,
  readTitlesToRefresh,
  storeEpisodes,
  storeTitle,
  type TitleRef,
} from "./catalogue-rows";

/**
 * How many titles to ask for at the same time, and how long to wait before the next ones. The Cinq
 * server allows 60 requests a minute without an account, and browsing needs most of those.
 */
const PACE = {
  device: { atOnce: 3, pauseMs: 0 },
  server: { atOnce: 1, pauseMs: 2500 },
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fetchSeasons(showId: number, wanted: number[]): Promise<ShowEpisodes> {
  const seasons: ShowEpisodes["seasons"] = [];
  for (let start = 0; start < wanted.length; start += MAX_SEASONS_PER_REQUEST) {
    const part = wanted.slice(start, start + MAX_SEASONS_PER_REQUEST);
    const found = (await fetchEpisodes(showId, part)).seasons;
    for (const season_number of part) {
      // A season TMDB lists but can't give counts as empty, or we would ask for it forever.
      const episodes = found.find((season) => season.season_number === season_number)?.episodes ?? [];
      seasons.push({ season_number, episodes });
    }
  }
  return { id: showId, seasons };
}

const loadChangedSeasons = (db: AppDatabase, details: TvDetails) => {
  const wanted = readSeasonsToLoad(db, details, localToday());
  return wanted.length > 0 ? fetchSeasons(details.id, wanted) : undefined;
};

/** Saves the details of a title and, for a show, fetches the episodes that are missing or can change. */
export async function saveToCatalogue(db: AppDatabase, details: MediaDetails) {
  const episodes = details.media_type === "tv" ? await loadChangedSeasons(db, details) : undefined;
  await storeTitle({ db, details, episodes, region: currentRegion() });
}

/**
 * Saves the details of a title that was opened. The episodes of a show follow when it is saved
 * to a list or a season is opened: most opened titles need none of that data.
 */
export async function saveOpenedTitle(db: AppDatabase, details: MediaDetails) {
  const isSaved = db.db.all(
    sql`SELECT 1 FROM watchlist_items WHERE media_type = ${details.media_type} AND id = ${details.id} LIMIT 1`,
  );
  if (isSaved.length > 0) await saveToCatalogue(db, details);
  else await storeTitle({ db, details, region: currentRegion() });
}

/** Loads what is not here yet, before marking everything up to an episode. */
export async function loadMissingSeasons(db: AppDatabase, showId: number) {
  const missing = db.db.all<{ season: number }>(sql`
    SELECT season FROM catalogue_seasons
    WHERE show_id = ${showId} AND season > 0 AND episode_count > 0 AND loaded_at IS NULL`);
  if (missing.length === 0) return;
  await storeEpisodes({ db, episodes: await fetchSeasons(showId, missing.map((row) => row.season)) });
}

/** Loads one season, when it is opened. */
export async function loadSeason({ db, showId, season }: { db: AppDatabase; showId: number; season: number }) {
  await storeEpisodes({ db, episodes: await fetchSeasons(showId, [season]) });
}

async function refreshTitle(db: AppDatabase, title: TitleRef) {
  try {
    await saveToCatalogue(db, await fetchDetails(title.media_type, title.id));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    postponeRefresh(db, title);
  }
}

async function run(db: AppDatabase) {
  await dataSourceReady;
  const { source, tmdbKey } = useDataSource.getState();
  if (source === "device" && !tmdbKey) return;

  const { atOnce, pauseMs } = PACE[source];
  const tried = new Set<string>();
  // Asked again after each round, because titles can be saved in the meantime.
  for (;;) {
    const due = readTitlesToRefresh(db, { region: currentRegion() })
      .filter((title) => !tried.has(`${title.media_type}:${title.id}`))
      .slice(0, atOnce);
    if (due.length === 0) break;
    if (tried.size > 0 && pauseMs > 0) await wait(pauseMs);
    for (const title of due) tried.add(`${title.media_type}:${title.id}`);
    const results = await Promise.allSettled(due.map((title) => refreshTitle(db, title)));
    const failed = results.find((result) => result.status === "rejected");
    // Offline, or too many requests: the rest would fail as well. The next run continues.
    if (failed) throw failed.reason;
  }
  await pruneCatalogue(db);
}

const running = new WeakMap<AppDatabase, Promise<void>>();

/**
 * Brings the dates of every saved title up to date, if they are due. Stops at the first
 * failure and rejects with it. Calling it while it runs joins the current run.
 */
export function refreshCatalogue(db: AppDatabase, { force = false } = {}): Promise<void> {
  if (force) expireTitles(db);
  const current = running.get(db);
  if (current) return current;
  const next = run(db).finally(() => running.delete(db));
  running.set(db, next);
  return next;
}
