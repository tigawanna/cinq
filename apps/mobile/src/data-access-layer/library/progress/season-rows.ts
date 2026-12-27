import { app } from "@cinq/db/jazz";
import type { RowsOf } from "../library";
import type { Transaction } from "../watchlist-rows";

/**
 * What was watched, one row per season: the numbers of the watched episodes in an array, and next to
 * it when, and what Trakt knows. Screens read it through `library.ts`. Everything that changes it goes
 * through `changeSeason`.
 *
 * Older versions had a row per episode (`watched_episodes`). Those are read along until
 * `old-episodes.ts` has moved them.
 */
export type SeasonRow = RowsOf<typeof app.watched_seasons>[number];
export type OldEpisodeRow = RowsOf<typeof app.watched_episodes>[number];

export interface SeasonMarks {
  /** By episode number. `trakt` is null for what Trakt doesn't know from us. */
  watched: Map<number, { watched_at: number; trakt: "sent" | "seen" | null }>;
  /** Still to be removed on Trakt. Such an episode can be watched again already. */
  removed: Set<number>;
}

const STRENGTH = { seen: 2, sent: 1 };
const strength = (trakt: "sent" | "seen" | null) => (trakt ? STRENGTH[trakt] : 0);

/** The rows of one season as one. Two phones can both have made a row for it. */
export function readMarks(rows: readonly SeasonRow[], old: readonly OldEpisodeRow[] = []): SeasonMarks {
  const marks: SeasonMarks = { watched: new Map(), removed: new Set() };
  const add = (episode: number, at: Date | undefined, trakt: "sent" | "seen" | null) => {
    const known = marks.watched.get(episode);
    marks.watched.set(episode, {
      watched_at: Math.max(at?.getTime() ?? 0, known?.watched_at ?? 0),
      trakt: known && strength(known.trakt) > strength(trakt) ? known.trakt : trakt,
    });
  };
  for (const { episodes, watched_at, trakt_sent, trakt_seen, trakt_removed } of rows) {
    const [sent, seen] = [new Set(trakt_sent), new Set(trakt_seen)];
    episodes.forEach((episode, index) =>
      add(episode, watched_at[index], seen.has(episode) ? "seen" : sent.has(episode) ? "sent" : null),
    );
    for (const episode of trakt_removed) marks.removed.add(episode);
  }
  for (const { episode, watched_at, trakt } of old) {
    if (trakt === "removed") marks.removed.add(episode);
    else add(episode, watched_at, trakt);
  }
  return marks;
}

function toColumns({ watched, removed }: SeasonMarks) {
  const inOrder = [...watched].sort(([a], [b]) => a - b);
  const known = (state: "sent" | "seen") => inOrder.filter(([, { trakt }]) => trakt === state).map(([episode]) => episode);
  return {
    episodes: inOrder.map(([episode]) => episode),
    watched_at: inOrder.map(([, { watched_at }]) => new Date(watched_at)),
    trakt_sent: known("sent"),
    trakt_seen: known("seen"),
    trakt_removed: [...removed].sort((a, b) => a - b),
  };
}

/** An episode that Trakt has must be removed there too, see `trakt/sync.ts`. */
export function unwatch({ watched, removed }: SeasonMarks, episode: number) {
  const known = watched.get(episode);
  if (!known) return;
  watched.delete(episode);
  if (known.trakt !== null) removed.add(episode);
}

/** Changes what was watched of one season. Takes the rows of older versions along, at most `maxOld`. */
export async function changeSeason(
  tx: Transaction,
  show_id: number,
  season: number,
  change: (marks: SeasonMarks) => void,
  maxOld = Infinity,
) {
  const [row, ...doubles] = await tx.all(app.watched_seasons.where({ show_id, season }));
  const old = (await tx.all(app.watched_episodes.where({ show_id, season }))).slice(0, maxOld);
  const marks = readMarks(row ? [row, ...doubles] : [], old);
  change(marks);

  for (const { id } of old) tx.delete(app.watched_episodes, id);
  for (const { id } of doubles) tx.delete(app.watched_seasons, id);
  const columns = toColumns(marks);
  const isEmpty = marks.watched.size + marks.removed.size === 0;
  if (!row) {
    if (!isEmpty) tx.insert(app.watched_seasons, { show_id, season, ...columns });
  } else if (isEmpty) tx.delete(app.watched_seasons, row.id);
  else if (doubles.length > 0 || JSON.stringify(columns) !== JSON.stringify(toColumns(readMarks([row])))) {
    tx.update(app.watched_seasons, row.id, columns);
  }
}

/** Groups things by the season they belong to. */
export function bySeason<T extends { show_id: number; season: number }>(rows: readonly T[]) {
  const seasons = new Map<string, { show_id: number; season: number; rows: T[] }>();
  for (const row of rows) {
    const key = `${row.show_id}:${row.season}`;
    const group = seasons.get(key);
    if (group) group.rows.push(row);
    else seasons.set(key, { show_id: row.show_id, season: row.season, rows: [row] });
  }
  return [...seasons.values()];
}
