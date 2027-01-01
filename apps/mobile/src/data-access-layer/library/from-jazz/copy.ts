import { app } from "@cinq/db/jazz";
import type { Db } from "jazz-tools";
import type { Transaction } from "../database/database";
import type { OnTrakt, TableName, TableRows } from "../database/tables";
import { openPhoneStore } from "./session";

/**
 * From 25 December 2026 to January 2027 the library was in Jazz. This copies all of it to SQLite, at the
 * first start of a version that has SQLite. What is in Jazz isn't changed, so when it stops halfway the
 * next start does it again.
 *
 * This folder, `packages/db/jazz`, `jazz-tools` and `jazz-rn` go together, once nobody has a version
 * with Jazz any more.
 */
export type JazzLibrary = { account: string } & { [Name in TableName]: TableRows[Name][] };

/** Jazz could have two rows for one thing. `better` says which of them to keep. */
function once<T>(rows: readonly T[], key: (row: T) => string, better: (a: T, b: T) => T): T[] {
  const kept = new Map<string, T>();
  for (const row of rows) {
    const known = kept.get(key(row));
    kept.set(key(row), known ? better(known, row) : row);
  }
  return [...kept.values()];
}

interface Watched {
  watched_at: number;
  trakt: OnTrakt;
}

/**
 * Two rows for one episode or movie. The last time counts, and so does everything Trakt knows:
 * "removed" next to a watched one means that it was unticked and ticked again, and Trakt still has it.
 */
function combine<T extends Watched>(a: T, b: T): T {
  if (a.trakt === "removed" && b.trakt === "removed") return a;
  if (a.trakt === "removed" || b.trakt === "removed") {
    const watched = a.trakt === "removed" ? b : a;
    return { ...watched, trakt: watched.trakt ?? "sent" };
  }
  const trakt = [a.trakt, b.trakt].includes("seen") ? "seen" : (a.trakt ?? b.trakt);
  return { ...a, watched_at: Math.max(a.watched_at, b.watched_at), trakt };
}

async function readWatchedEpisodes(db: Db) {
  const [seasons, old] = await Promise.all([db.all(app.watched_seasons), db.all(app.watched_episodes)]);
  const rows: TableRows["watched_episodes"][] = [];
  for (const { show_id, season, episodes, watched_at, trakt_sent, trakt_seen, trakt_removed } of seasons) {
    const [sent, seen] = [new Set(trakt_sent), new Set(trakt_seen)];
    episodes.forEach((episode, index) => {
      const trakt = seen.has(episode) ? "seen" : sent.has(episode) ? "sent" : null;
      rows.push({ show_id, season, episode, watched_at: watched_at[index]?.getTime() ?? 0, trakt });
    });
    for (const episode of trakt_removed) rows.push({ show_id, season, episode, watched_at: 0, trakt: "removed" });
  }
  // Older still: a row per episode, which a phone may not have moved yet.
  for (const { show_id, season, episode, watched_at, trakt } of old) {
    rows.push({ show_id, season, episode, watched_at: watched_at.getTime(), trakt });
  }
  return once(rows, (row) => `${row.show_id}/${row.season}/${row.episode}`, combine);
}

const title = (row: { media_type: string; tmdb_id: number }) => `${row.media_type}/${row.tmdb_id}`;

export async function readJazzRows(db: Db, account: string): Promise<JazzLibrary> {
  const ownLists = app.watchlists.where({ "$createdBy.account": account }).include({ items: app.watchlist_items });
  const [lists, watched_episodes, movies, muted, settings, titles, seasons] = await Promise.all([
    db.all(ownLists),
    readWatchedEpisodes(db),
    db.all(app.watched_movies),
    db.all(app.muted_titles),
    db.all(app.settings),
    db.all(app.catalogue_titles),
    db.all(app.catalogue_seasons),
  ]);
  const settingsOnce = once(settings, (row) => row.phone ?? "", (a, b) => (b.changed_at > a.changed_at ? b : a));
  return {
    account,
    lists: once(
      lists.map(({ key: id, name, created_at }) => ({ id, name, created_at: created_at.getTime() })),
      (row) => row.id,
      (a, b) => (b.name === null ? a : b),
    ),
    list_items: once(
      lists.flatMap(({ key: list_id, items }) =>
        items.map(({ id: _, ...row }) => ({ ...row, list_id, added_at: row.added_at.getTime() })),
      ),
      (row) => `${row.list_id}/${title(row)}`,
      (_, b) => b,
    ),
    watched_episodes,
    watched_movies: once(
      movies.map(({ tmdb_id, watched_at, trakt }) => ({ tmdb_id, watched_at: watched_at.getTime(), trakt })),
      (row) => String(row.tmdb_id),
      combine,
    ),
    muted_titles: once(
      muted.map(({ media_type, tmdb_id, muted_at }) => ({ media_type, tmdb_id, muted_at: muted_at.getTime() })),
      title,
      (a) => a,
    ),
    settings: settingsOnce.map(({ id: _, changed_at: __, phone, ...row }) => ({ ...row, phone: phone ?? "" })),
    catalogue_titles: once(
      titles.map(({ id: _, ...row }) => ({
        ...row,
        refreshed_at: row.refreshed_at.getTime(),
        refresh_after: row.refresh_after.getTime(),
      })),
      title,
      (a, b) => (b.refreshed_at > a.refreshed_at ? b : a),
    ),
    catalogue_seasons: once(
      seasons.map(({ id: _, ...row }) => row),
      (row) => `${row.show_id}/${row.season}`,
      // The one with episodes.
      (a, b) => (b.is_loaded && !a.is_loaded ? b : a),
    ),
  };
}

export async function readJazzLibrary(): Promise<JazzLibrary> {
  const store = await openPhoneStore();
  try {
    return await readJazzRows(store.db, store.account);
  } finally {
    await store.close();
  }
}

/** Stores it, and checks that every row arrived: a library that misses something must not count as copied. */
export async function storeJazzLibrary(tx: Transaction, { account: _, ...tables }: JazzLibrary) {
  const store = async <Name extends TableName>(name: Name, rows: readonly TableRows[Name][]) => {
    const stored = await tx.insert(name, rows);
    if (stored !== rows.length) throw new Error(`Only ${stored} of ${rows.length} rows of ${name} were copied.`);
  };
  await store("lists", tables.lists);
  await store("list_items", tables.list_items);
  await store("watched_episodes", tables.watched_episodes);
  await store("watched_movies", tables.watched_movies);
  await store("muted_titles", tables.muted_titles);
  await store("settings", tables.settings);
  await store("catalogue_titles", tables.catalogue_titles);
  await store("catalogue_seasons", tables.catalogue_seasons);
}
