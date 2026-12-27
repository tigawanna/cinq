import { app } from "@cinq/db/jazz";
import { setTraktInSync, useTrakt } from "@/store/trakt-store";
import { BackupError } from "../backup/format";
import type { LibraryDb } from "../jazz";
import { readLibrary, type RowsOf } from "../library";
import { episodeKey } from "../progress/keys";
import { bySeason, changeSeason, readMarks, type OldEpisodeRow, type SeasonMarks, type SeasonRow } from "../progress/season-rows";
import { mergeLibrary, writeInParts, type Transaction } from "../watchlist-rows";
import { readActivity, readHistory, writeHistory, type TraktApi } from "./api";
import { withTrakt } from "./connection";
import { planImport } from "./import";
import { readTraktFiles } from "./read-export";

/**
 * Keeps what was watched the same in Cinq and on Trakt. Lists aren't part of it.
 *
 * Next to each episode and movie Jazz has what Trakt knows about it (`trakt` in the schema), so there is
 * no copy of the history to compare with. The first time both sides are added together and nothing is removed.
 * After that a sync:
 *
 * 1. removes on Trakt what is no longer watched here,
 * 2. sends what is new here,
 * 3. and, when something changed on Trakt, adds what is new there and removes here what is gone there.
 *
 * Only what was `seen` on Trakt can be removed by step 3. Trakt numbers some episodes differently
 * than TMDB, and what it never had can't be gone.
 */

interface Episode {
  show_id: number;
  season: number;
  episode: number;
  watched_at: Date;
  trakt: "sent" | "seen" | "removed" | null;
}
type MovieRow = RowsOf<typeof app.watched_movies>[number];
type Row = ({ kind: "episode"; key: string } & Episode) | ({ kind: "movie"; key: string } & MovieRow);

const DAY = 24 * 3_600_000;
const ROWS_PER_REQUEST = 500;

const movieKey = (id: number) => `movie:${id}`;

async function readRows({ db }: LibraryDb): Promise<Row[]> {
  const [seasons, old, movies] = await Promise.all([
    db.all(app.watched_seasons),
    db.all(app.watched_episodes),
    db.all(app.watched_movies),
  ]);
  const rows = bySeason<SeasonRow | OldEpisodeRow>([...seasons, ...old]);
  const episodes = rows.flatMap(({ show_id, season, rows: both }): Episode[] => {
    const { watched, removed } = readMarks(
      both.filter((row) => "episodes" in row),
      both.filter((row) => "episode" in row),
    );
    return [
      ...[...watched].map(([episode, { watched_at, trakt }]) => ({ show_id, season, episode, watched_at: new Date(watched_at), trakt })),
      ...[...removed].map((episode) => ({ show_id, season, episode, watched_at: new Date(0), trakt: "removed" as const })),
    ];
  });
  return [
    ...episodes.map((row) => ({ kind: "episode" as const, key: episodeKey(row.show_id, row.season, row.episode), ...row })),
    ...movies.map((row) => ({ kind: "movie" as const, key: movieKey(row.tmdb_id), ...row })),
  ];
}

/** Episodes go per season, and movies one by one. Taps can come in between, so look at what is there now. */
const changeRows = (
  db: LibraryDb,
  rows: readonly Row[],
  changeEpisode: (marks: SeasonMarks, row: Episode) => void,
  changeMovie: (tx: Transaction, row: MovieRow) => void,
) =>
  writeInParts(db, [
    ...bySeason(rows.filter((row) => row.kind === "episode")).map((group) => (tx: Transaction) =>
      changeSeason(tx, group.show_id, group.season, (marks) => {
        for (const row of group.rows) changeEpisode(marks, row);
      }),
    ),
    ...rows.filter((row) => row.kind === "movie").map((row) => (tx: Transaction) => changeMovie(tx, row)),
  ]);

const setRows = (db: LibraryDb, rows: readonly Row[], trakt: "sent" | "seen") =>
  changeRows(
    db,
    rows,
    ({ watched, removed }, { episode }) => {
      const known = watched.get(episode);
      if (known) known.trakt = trakt;
      // Unmarked while it was being sent, so Trakt has it now.
      else removed.add(episode);
    },
    (tx, row) => tx.update(app.watched_movies, row.id, { trakt }),
  );

const deleteRows = (db: LibraryDb, rows: readonly Row[]) =>
  changeRows(
    db,
    rows,
    ({ watched, removed }, { episode, trakt }) => {
      if (trakt === "removed") removed.delete(episode);
      else if (watched.get(episode)?.trakt === "seen") watched.delete(episode);
    },
    (tx, row) => tx.delete(app.watched_movies, row.id),
  );

/** Two phones can both have a row for one episode. Trakt must get it once. */
const once = (rows: readonly Row[]) => [...new Map(rows.map((row) => [row.key, row])).values()];

/** Sends rows in parts, and keeps in Jazz what has arrived after each part. */
async function send(api: TraktApi, change: "add" | "remove", rows: readonly Row[], onSent: (keys: Set<string>) => Promise<void>) {
  const all = once(rows);
  for (let start = 0; start < all.length; start += ROWS_PER_REQUEST) {
    const part = all.slice(start, start + ROWS_PER_REQUEST);
    await writeHistory(api, change, {
      episodes: part.filter((row) => row.kind === "episode"),
      movies: part.filter((row) => row.kind === "movie"),
    });
    await onSent(new Set(part.map((row) => row.key)));
  }
}

/** Reads the history on Trakt, and what of it isn't here. */
async function readTrakt(db: LibraryDb, api: TraktApi) {
  const { files, isComplete } = await readHistory(api);
  const { data } = readTraktFiles(files);
  const keys = new Set([
    ...data.watched_episodes.map((row) => episodeKey(row.show_id, row.season, row.episode)),
    ...data.watched_movies.map((row) => movieKey(row.id)),
  ]);
  const plan = planImport(await readLibrary(db), { data, skipped: 0 }).data;
  return { keys, isComplete, plan };
}

async function syncWatched(db: LibraryDb, api: TraktApi) {
  const { combinedWith, activity: known, readAt } = useTrakt.getState();
  const isFirst = combinedWith !== db.account;
  const rows = await readRows(db);
  const activity = await readActivity(api);
  const mustRead = isFirst || activity !== known || readAt < Date.now() - DAY;
  const trakt = mustRead ? await readTrakt(db, api) : null;

  const removed = rows.filter((row) => row.trakt === "removed");
  const watched = rows.filter((row) => row.trakt !== "removed");
  const removedKeys = new Set(removed.map((row) => row.key));
  // Unmarked and marked again since the last sync: it is removed there first, so it has to be sent again.
  const isThere = (row: Row) => Boolean(trakt?.keys.has(row.key)) && (isFirst || !removedKeys.has(row.key));
  const isNew = (row: Row) => row.trakt === null || (isFirst && trakt !== null);
  const toSend = watched.filter((row) => isNew(row) && !isThere(row));
  const gone = trakt?.isComplete && !isFirst ? watched.filter((row) => row.trakt === "seen" && !isThere(row)) : [];
  const seenCount = watched.filter((row) => row.trakt === "seen").length;
  if (gone.length > 20 && gone.length > seenCount / 2) {
    setTraktInSync(false);
    throw new BackupError(
      `${gone.length.toLocaleString()} things you watched are gone on Trakt, so Cinq stopped syncing and kept them. Turn it on again to send them back.`,
    );
  }

  // The first time nothing is removed on either side.
  if (isFirst) await deleteRows(db, removed);
  else await send(api, "remove", removed, (keys) => deleteRows(db, removed.filter((row) => keys.has(row.key))));
  await send(api, "add", toSend, (keys) => setRows(db, toSend.filter((row) => keys.has(row.key)), "sent"));

  if (trakt) {
    await setRows(db, watched.filter((row) => isThere(row) && row.trakt !== "seen"), "seen");
    await deleteRows(db, gone);
    const { plan } = trakt;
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
    combinedWith: db.account,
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
      useTrakt.setState({ error: error instanceof BackupError ? error.message : "The sync didn't work. Cinq tries again later." });
    } finally {
      useTrakt.setState({ isSyncing: false });
    }
  });
  return last;
}
