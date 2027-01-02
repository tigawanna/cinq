import { BackendMismatchError } from "event-sourced-sqlite";
import { isApiError } from "@/data-access-layer/api/errors";
import { useAccount, type AccountProblem } from "@/store/account-store";
import type { LibraryDb } from "../database/database";
import type { ItemRow } from "../database/tables";
import { updateMovieStatus, updateShowStatus } from "../progress/list-status";
import { untickMovie } from "../progress/ticks";

/** The copies in the lists of movies that were watched on this phone. */
const readWatchedMovies = (db: LibraryDb) =>
  db.rows(
    "list_items",
    `WHERE media_type = 'movie' AND status = 'watched'
       AND tmdb_id IN (SELECT tmdb_id FROM watched_movies WHERE trakt IS NOT 'removed')`,
  );

/**
 * Your other phones only send the status of a title, and this one may know more. So after their changes:
 *
 * - a movie that was unticked there is unticked here too,
 * - a title that this phone has watched further than they know gets its status back.
 */
async function followOtherPhones(db: LibraryDb, watchedBefore: readonly ItemRow[]) {
  const before = new Map(watchedBefore.map((item) => [item.key, item.added_at]));
  await db.write(async (tx) => {
    const unticked = (await tx.rows("list_items", "WHERE media_type = 'movie' AND status IS NULL")).filter(
      // Removed and added again there is not unticking: that phone may not know it was watched.
      (item) => before.get(item.key) === item.added_at,
    );
    for (const id of new Set(unticked.map((item) => item.tmdb_id))) await untickMovie(tx, id);
    const behind = await tx.rows("list_items", "WHERE status IS NOT 'watched'");
    const ids = (type: ItemRow["media_type"]) => behind.filter((item) => item.media_type === type).map((item) => item.tmdb_id);
    await updateMovieStatus(tx, ids("movie"), "raise");
    await updateShowStatus(tx, ids("tv"), "raise");
  });
}

/** Sends what changed in the lists, and gets what changed on your other phones. */
export async function syncLists(db: LibraryDb, signal?: AbortSignal) {
  const watchedBefore = await readWatchedMovies(db);
  const { backendId } = await db.events.state();
  const { applied, pushError } = await db.events.sync({ signal });
  if (applied > 0) {
    // The first time with an account, its lists say nothing about what was unticked.
    const isSameAccount = backendId !== null && backendId === (await db.events.state()).backendId;
    await followOtherPhones(db, isSameAccount ? watchedBefore : []);
  }
  if (pushError) throw pushError;
}

/** The transport wraps an answer of the server, see `createTransport`. */
function problemOf(error: unknown): AccountProblem {
  if (error instanceof BackendMismatchError) return "otherAccount";
  const answer = error instanceof Error && isApiError(error.cause) ? error.cause : error;
  if (!isApiError(answer)) return "server";
  if (answer.status === 0) return "offline";
  return answer.isUnauthorized ? "signedOut" : "server";
}

/** `syncLists`, and keeps what the account screen shows. Never throws: what failed is sent the next time. */
export async function syncWithAccount({ db, email, signal }: { db: LibraryDb; email: string | null; signal: AbortSignal }) {
  useAccount.setState({ isSyncing: true });
  let result: { problem: AccountProblem } | { problem: null; email: string | null; syncedAt: number };
  try {
    await syncLists(db, signal);
    result = { problem: null, email, syncedAt: Date.now() };
  } catch (error) {
    if (signal.aborted) return;
    const problem = problemOf(error);
    if (problem === "server") console.warn("[account] sync failed", error);
    result = { problem };
  }
  const [waiting, deadLetters] = await Promise.all([db.events.pendingEvents(), db.events.deadLetters()]);
  // Signed out meanwhile: this is about somebody who is gone.
  if (signal.aborted) return;
  const refused = deadLetters.filter((letter) => letter.direction === "outbound").length;
  useAccount.setState({ ...result, isSyncing: false, waiting: waiting.length, refused });
}
