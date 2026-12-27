import { app } from "@cinq/db/jazz";
import type { LibraryDb } from "../jazz";
import { ROWS_AT_ONCE, write } from "../watchlist-rows";
import { bySeason, changeSeason } from "./season-rows";

/**
 * Until 26 December 2026 every watched episode had a row of its own. This moves them into one row per
 * season, a few at a time. Until that is done both are read, so nothing is missing meanwhile, and when
 * it stops halfway the next start goes on. It can go, with the table, when nobody has such a version
 * any more.
 */
export async function moveOldEpisodes(db: LibraryDb, signal?: AbortSignal) {
  const steps = bySeason(await db.db.all(app.watched_episodes)).flatMap(({ show_id, season, rows }) =>
    Array.from({ length: Math.ceil(rows.length / ROWS_AT_ONCE) }, (_, step) => ({
      show_id,
      season,
      count: Math.min(ROWS_AT_ONCE, rows.length - step * ROWS_AT_ONCE),
    })),
  );
  while (steps.length > 0 && !signal?.aborted) {
    const part = steps.splice(0, 1);
    let count = part[0]!.count;
    while (steps[0] && count + steps[0].count <= ROWS_AT_ONCE) {
      count += steps[0].count;
      part.push(steps.shift()!);
    }
    await write(db, async (tx) => {
      for (const { show_id, season } of part) await changeSeason(tx, show_id, season, () => undefined, ROWS_AT_ONCE);
    });
    // Taps and the screen get their turn.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}
