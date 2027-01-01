import type { Transaction } from "../database/database";
import { localToday } from "@/lib/calendar-date";

/**
 * The status of a title in your lists follows from what was watched: `watched` once a movie, or every episode
 * that is out, has been seen. It is stored because your other phones and your friends get the lists, but not
 * the episodes behind them.
 *
 * Another phone may know less than the one that set a status. So it only goes down after something the user did.
 */

/** `exact`: as it is now. `raise`: only further, for when nobody unticked anything. */
type Mode = "exact" | "raise";

const MOVIES = `
  SELECT wanted.value AS id, iif(w.tmdb_id IS NULL, NULL, 'watched') AS status, w.watched_at AS status_at
  FROM json_each(?1) wanted LEFT JOIN watched_movies w ON w.tmdb_id = wanted.value AND w.trakt IS NOT 'removed'`;

// Specials don't count: nobody has to watch them to be done with a show.
const SHOWS = `
  SELECT wanted.value AS id,
    CASE
      WHEN count(w.show_id) = 0 THEN NULL
      WHEN EXISTS (SELECT 1 FROM catalogue_seasons s WHERE s.show_id = wanted.value AND s.season > 0 AND s.is_loaded)
        AND NOT EXISTS (
          SELECT 1 FROM catalogue_seasons s, json_each(s.episodes) e
          WHERE s.show_id = wanted.value AND s.season > 0 AND e.value ->> 'air_date' <= ?2 AND NOT EXISTS (
            SELECT 1 FROM watched_episodes seen
            WHERE seen.show_id = s.show_id AND seen.season = s.season AND seen.episode = e.value ->> 'episode'
              AND seen.trakt IS NOT 'removed'))
        AND NOT EXISTS (
          SELECT 1 FROM catalogue_seasons s
          WHERE s.show_id = wanted.value AND s.season > 0 AND NOT s.is_loaded AND s.air_date <= ?2)
      THEN 'watched'
      ELSE 'watching'
    END AS status,
    max(w.watched_at) AS status_at
  FROM json_each(?1) wanted LEFT JOIN watched_episodes w ON w.show_id = wanted.value AND w.trakt IS NOT 'removed'
  GROUP BY wanted.value`;

const WHEN: Record<Mode, string> = {
  exact: "list_items.status IS NOT now.status",
  raise: "now.status IS NOT NULL AND (list_items.status IS NULL OR (list_items.status = 'watching' AND now.status = 'watched'))",
};

const update = (type: "movie" | "tv", now: string, mode: Mode) => `
  UPDATE list_items SET status = now.status, status_at = iif(now.status IS NULL, NULL, now.status_at)
  FROM (${now}) now
  WHERE list_items.media_type = '${type}' AND list_items.tmdb_id = now.id AND ${WHEN[mode]}`;

const idsOf = (ids: Iterable<number>) => JSON.stringify([...new Set(ids)]);

export const updateMovieStatus = (tx: Transaction, ids: Iterable<number>, mode: Mode) =>
  tx.run("list_items", update("movie", MOVIES, mode), [idsOf(ids)]);

export const updateShowStatus = (tx: Transaction, ids: Iterable<number>, mode: Mode) =>
  tx.run("list_items", update("tv", SHOWS, mode), [idsOf(ids), localToday()]);
