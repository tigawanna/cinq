import { MAX_SEASONS_PER_REQUEST, type MediaDetails, type ShowEpisodes, type TvDetails } from "@cinq/tmdb";
import { ApiError } from "@/data-access-layer/api/errors";
import { fetchDetails, fetchEpisodes } from "@/data-access-layer/tmdb/api";
import { localToday } from "@/lib/calendar-date";
import { dataSourceReady, useDataSource } from "@/store/data-source-store";
import type { LibraryDb } from "../database/database";
import { readRegion } from "../settings/settings-rows";
import {
  expireTitles,
  needsEpisodes,
  postponeRefresh,
  pruneCatalogue,
  readKnownSeasons,
  readSeasonsToLoad,
  readTitlesToRefresh,
  storeEpisodes,
  storeTitle,
  type TitleRef,
} from "./catalogue-rows";
import { missingSeasons } from "./progress-rows";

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

async function loadChangedSeasons(db: LibraryDb, details: TvDetails) {
  const wanted = await readSeasonsToLoad(db, details, localToday());
  return wanted.length > 0 ? fetchSeasons(details.id, wanted) : undefined;
}

/** Saves the details of a title and, for a show, fetches the episodes that are missing or can change. */
export async function saveToCatalogue(db: LibraryDb, details: MediaDetails) {
  const episodes = details.media_type === "tv" ? await loadChangedSeasons(db, details) : undefined;
  await storeTitle({ db, details, episodes, region: await readRegion(db) });
}

/**
 * Saves the details of a title that was opened or watched. The episodes of a show follow when it is saved
 * to a list, when you are in the middle of it, or when a season is opened: most titles need none of that data.
 */
export async function saveOpenedTitle(db: LibraryDb, details: MediaDetails) {
  if (details.media_type === "movie" || (await needsEpisodes(db, details))) await saveToCatalogue(db, details);
  else await storeTitle({ db, details, region: await readRegion(db) });
}

/** Loads what is not here yet, before marking everything up to an episode. */
export async function loadMissingSeasons(db: LibraryDb, showId: number) {
  const missing = missingSeasons(await readKnownSeasons(db, showId));
  if (missing.length === 0) return;
  await storeEpisodes({ db, episodes: await fetchSeasons(showId, missing.map((row) => row.season)) });
}

/** Loads one season, when it is opened. */
export async function loadSeason({ db, showId, season }: { db: LibraryDb; showId: number; season: number }) {
  await storeEpisodes({ db, episodes: await fetchSeasons(showId, [season]) });
}

async function refreshTitle(db: LibraryDb, title: TitleRef) {
  try {
    await saveOpenedTitle(db, await fetchDetails(title.media_type, title.id));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    await postponeRefresh(db, title);
  }
}

async function run(db: LibraryDb) {
  await dataSourceReady;
  const { source, tmdbKey } = useDataSource.getState();
  if (source === "device" && !tmdbKey) return;

  const { atOnce, pauseMs } = PACE[source];
  const tried = new Set<string>();
  // Asked again after each round, because titles can be saved in the meantime.
  for (;;) {
    const due = (await readTitlesToRefresh(db, { region: await readRegion(db) }))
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

let running: Promise<void> | null = null;

/**
 * Brings the dates of every title in your lists or in Tracked up to date, if they are due. Stops at the first
 * failure and rejects with it. Calling it while it runs joins the current run.
 */
export async function refreshCatalogue(db: LibraryDb, { force = false } = {}): Promise<void> {
  if (force) await expireTitles(db);
  running ??= run(db).finally(() => {
    running = null;
  });
  return running;
}
