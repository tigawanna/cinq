import { t } from "@/locales/text";
import { setTraktInSync, useTrakt } from "@/store/trakt-store";
import { BackupError } from "../backup/format";
import type { LibraryDb, Transaction } from "../database/database";
import type { EpisodeRow, MovieRow } from "../database/tables";
import { readLibrary } from "../library";
import { episodeKey } from "../progress/keys";
import { updateMovieStatus, updateShowStatus } from "../progress/list-status";
import { mergeLibrary } from "../watchlist-rows";
import { readActivity, readHistory, writeHistory, type TraktApi } from "./api";
import { withTrakt } from "./connection";
import { planImport } from "./import";
import { readTraktFiles } from "./read-export";

/**
 * Keeps what was watched the same in Cinq and on Trakt. Lists aren't part of it.
 *
 * Next to each episode and movie is what Trakt knows about it (`trakt`, see `OnTrakt`), so there is no copy
 * of the history to compare with. The first time both sides are added together and nothing is removed.
 * After that a sync:
 *
 * 1. removes on Trakt what is no longer watched here,
 * 2. sends what is new here,
 * 3. and, when something changed on Trakt, adds what is new there and removes here what is gone there.
 *
 * Only what was `seen` on Trakt can be removed by step 3. Trakt numbers some episodes differently
 * than TMDB, and what it never had can't be gone.
 */

type Row = ({ kind: "episode"; key: string } & EpisodeRow) | ({ kind: "movie"; key: string } & MovieRow);

const DAY = 24 * 3_600_000;
const ROWS_PER_REQUEST = 500;

const movieKey = (id: number) => `movie:${id}`;

async function readRows(db: LibraryDb): Promise<Row[]> {
  const [episodes, movies] = await Promise.all([db.rows("watched_episodes"), db.rows("watched_movies")]);
  return [
    ...episodes.map((row) => ({ kind: "episode" as const, key: episodeKey(row.show_id, row.season, row.episode), ...row })),
    ...movies.map((row) => ({ kind: "movie" as const, key: movieKey(row.tmdb_id), ...row })),
  ];
}

/** Trakt has these. What was unticked while it was being sent has no row any more, and must be removed there. */
const setRows = (db: LibraryDb, rows: readonly Row[], trakt: "sent" | "seen") =>
  db.write(async (tx) => {
    const unticked = rows.map((row) => ({ ...row, trakt: "removed" as const }));
    const onConflict = `DO UPDATE SET trakt = '${trakt}' WHERE trakt IS NOT 'removed'`;
    await tx.insert("watched_episodes", unticked.filter((row) => row.kind === "episode"), onConflict);
    await tx.insert("watched_movies", unticked.filter((row) => row.kind === "movie"), onConflict);
  });

/** Taps can come in between, so these only change rows that are still in the state they were in. */
const changeRows = (
  db: LibraryDb,
  rows: readonly Row[],
  change: (table: string) => string,
  then?: (tx: Transaction) => Promise<void>,
) =>
  db.write(async (tx) => {
    const list = (kind: Row["kind"]) => JSON.stringify(rows.filter((row) => row.kind === kind));
    await tx.run(
      "watched_episodes",
      `${change("watched_episodes")} AND (show_id, season, episode) IN
         (SELECT value ->> 'show_id', value ->> 'season', value ->> 'episode' FROM json_each(?))`,
      [list("episode")],
    );
    await tx.run(
      "watched_movies",
      `${change("watched_movies")} AND tmdb_id IN (SELECT value ->> 'tmdb_id' FROM json_each(?))`,
      [list("movie")],
    );
    await then?.(tx);
  });

/** They are removed on Trakt, or it doesn't matter there. */
async function forgetRemoved(db: LibraryDb, rows: readonly Row[]) {
  await changeRows(db, rows, (table) => `DELETE FROM ${table} WHERE trakt = 'removed'`);
  // Ticked again while they were being removed, so Trakt has to get them again.
  await changeRows(db, rows, (table) => `UPDATE ${table} SET trakt = NULL WHERE trakt = 'sent'`);
}

const deleteGone = (db: LibraryDb, rows: readonly Row[]) =>
  changeRows(
    db,
    rows,
    (table) => `DELETE FROM ${table} WHERE trakt = 'seen'`,
    async (tx) => {
      await updateShowStatus(tx, rows.flatMap((row) => (row.kind === "episode" ? [row.show_id] : [])), "exact");
      await updateMovieStatus(tx, rows.flatMap((row) => (row.kind === "movie" ? [row.tmdb_id] : [])), "exact");
    },
  );

/** Sends rows in parts, and stores what has arrived after each part. */
async function send(api: TraktApi, change: "add" | "remove", rows: readonly Row[], onSent: (part: Row[]) => Promise<void>) {
  for (let start = 0; start < rows.length; start += ROWS_PER_REQUEST) {
    const part = rows.slice(start, start + ROWS_PER_REQUEST);
    await writeHistory(api, change, {
      episodes: part.filter((row) => row.kind === "episode"),
      movies: part.filter((row) => row.kind === "movie"),
    });
    await onSent(part);
  }
}

/** Reads the history on Trakt. */
async function readTrakt(api: TraktApi) {
  const { files, isComplete } = await readHistory(api);
  const { data } = readTraktFiles(files);
  const keys = new Set([
    ...data.watched_episodes.map((row) => episodeKey(row.show_id, row.season, row.episode)),
    ...data.watched_movies.map((row) => movieKey(row.id)),
  ]);
  return { keys, isComplete, data };
}

async function syncWatched(db: LibraryDb, api: TraktApi) {
  const { combinedWith, activity: known, readAt } = useTrakt.getState();
  const isFirst = combinedWith !== db.id;
  const activity = await readActivity(api);
  const mustRead = isFirst || activity !== known || readAt < Date.now() - DAY;
  const trakt = mustRead ? await readTrakt(api) : null;

  // After asking Trakt, which takes a while: what was tapped meanwhile counts too.
  const rows = await readRows(db);
  const removed = rows.filter((row) => row.trakt === "removed");
  const watched = rows.filter((row) => row.trakt !== "removed");
  const removedKeys = new Set(removed.map((row) => row.key));
  const isThere = (row: Row) => Boolean(trakt?.keys.has(row.key));
  const isNew = (row: Row) => row.trakt === null || (isFirst && trakt !== null);
  const toSend = watched.filter((row) => isNew(row) && !isThere(row));
  const gone = trakt?.isComplete && !isFirst ? watched.filter((row) => row.trakt === "seen" && !isThere(row)) : [];
  const seenCount = watched.filter((row) => row.trakt === "seen").length;
  if (gone.length > 20 && gone.length > seenCount / 2) {
    setTraktInSync(false);
    throw new BackupError(
      t("trakt.goneOnTrakt", { number: gone.length.toLocaleString() }),
    );
  }

  // The first time nothing is removed on either side.
  if (isFirst) await forgetRemoved(db, removed);
  else await send(api, "remove", removed, (part) => forgetRemoved(db, part));
  await send(api, "add", toSend, (part) => setRows(db, part, "sent"));

  if (trakt) {
    await setRows(db, watched.filter((row) => isThere(row) && row.trakt !== "seen"), "seen");
    await deleteGone(db, gone);
    const plan = planImport(await readLibrary(db), { data: trakt.data, skipped: 0 }).data;
    const isWanted = (key: string) => isFirst || !removedKeys.has(key);
    const watched_episodes = plan.watched_episodes.filter((row) => isWanted(episodeKey(row.show_id, row.season, row.episode)));
    const watched_movies = plan.watched_movies.filter((row) => isWanted(movieKey(row.id)));
    // Only shows with something new: one that was taken out of the lists here must not come back.
    const shows = new Set(watched_episodes.map((row) => row.show_id));
    const items = plan.items.filter((item) => shows.has(item.id));
    const lists = plan.lists.filter((list) => items.some((item) => item.list_id === list.id));
    const incoming = { lists, items, watched_episodes, watched_movies, muted_titles: [] };
    if (shows.size + watched_movies.length > 0) await mergeLibrary({ db, incoming, trakt: "seen" });
  }

  // What Cinq just sent is no reason to read everything again.
  const hasSent = toSend.length > 0 || (!isFirst && removed.length > 0);
  const latest = hasSent ? await readActivity(api) : activity;
  // Turned off meanwhile: that already forgot all of this.
  api.signal.throwIfAborted();
  useTrakt.setState({
    combinedWith: db.id,
    activity: latest,
    syncedAt: Date.now(),
    ...(trakt ? { readAt: Date.now() } : {}),
  });
}

let last: Promise<void> = Promise.resolve();

/** One at a time. A failed sync changes nothing that the next one can't pick up. */
export function syncWithTrakt(db: LibraryDb, signal: AbortSignal): Promise<void> {
  last = last.then(async () => {
    if (signal.aborted || !useTrakt.getState().isInSync) return;
    useTrakt.setState({ isSyncing: true, error: null });
    try {
      await withTrakt(signal, (api) => syncWatched(db, api));
    } catch (error) {
      if (signal.aborted) return;
      console.warn("[trakt] sync failed", error);
      useTrakt.setState({ error: error instanceof BackupError ? error.message : t("trakt.syncFailed") });
    } finally {
      useTrakt.setState({ isSyncing: false });
    }
  });
  return last;
}
