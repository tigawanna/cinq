import type { MediaType } from "@cinq/tmdb";
import type { TitleName } from "../backup/format";
import type { Reader, Transaction } from "../database/database";
import type { CatalogueTitle } from "../database/tables";

/** What was watched and needn't be in any list: its name, and what TMDB still has to tell about it. */

/** Only a name so far. TMDB was never asked about it, or doesn't have it. */
export const isOnlyAName = (row: Pick<CatalogueTitle, "refreshed_at">) => row.refreshed_at === 0;

/** Keeps the names that came with an import, until TMDB tells the rest. Never changes what is known. */
export const keepNames = (tx: Transaction, names: readonly TitleName[]) =>
  tx.insert(
    "catalogue_titles",
    names.map(({ id: tmdb_id, media_type, title }) => ({
      media_type,
      tmdb_id,
      title,
      poster_path: null,
      backdrop_path: null,
      vote_average: null,
      status: null,
      first_date: null,
      theatrical_date: null,
      theatrical_country: null,
      digital_date: null,
      digital_country: null,
      region: "",
      refreshed_at: 0,
      refresh_after: 0,
    })),
  );

/** Shows that were just watched, of which not every season is here: makes them due. */
export const needEpisodes = (tx: Transaction, showIds: readonly number[]) =>
  tx.run(
    "catalogue_titles",
    `UPDATE catalogue_titles SET refresh_after = 0
     WHERE media_type = 'tv' AND refresh_after > 0 AND tmdb_id IN (SELECT value FROM json_each(?))
       AND EXISTS (SELECT 1 FROM catalogue_seasons s
         WHERE s.show_id = tmdb_id AND s.season > 0 AND s.episode_count > 0 AND NOT s.is_loaded)`,
    [JSON.stringify([...new Set(showIds)])],
  );

export interface TrackedRef {
  media_type: MediaType;
  id: number;
  /** The last time something of it was watched. */
  watched_at: number;
}

/** Every show and movie that was watched, the last one first. */
export async function readTrackedRefs(reader: Reader): Promise<TrackedRef[]> {
  const [shows, movies] = await Promise.all([
    // One row per show: with `max`, SQLite takes the other columns from the row that has it.
    reader.rows("watched_episodes", "WHERE trakt IS NOT 'removed' GROUP BY show_id HAVING max(watched_at) IS NOT NULL"),
    reader.rows("watched_movies", "WHERE trakt IS NOT 'removed'"),
  ]);
  return [
    ...shows.map(({ show_id: id, watched_at }) => ({ media_type: "tv" as const, id, watched_at })),
    ...movies.map(({ tmdb_id: id, watched_at }) => ({ media_type: "movie" as const, id, watched_at })),
  ].sort((a, b) => b.watched_at - a.watched_at);
}
