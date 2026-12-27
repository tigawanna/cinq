import { app } from "@cinq/db/jazz";
import type { LibraryDb } from "../jazz";
import { readLibrary, toLibraryData } from "../library";
import { mergeLibrary, write, writeInParts } from "../watchlist-rows";

/** Every table with rows that belong to one person. Titles of a list go before the list. */
const OWN_TABLES = [
  app.watchlist_items,
  app.watchlists,
  app.watched_seasons,
  app.watched_episodes,
  app.watched_movies,
  app.muted_titles,
  app.settings,
  app.catalogue_titles,
  app.catalogue_seasons,
] as const;

/** Reads tables of different shapes in one loop. Only ids are used. */
const anyTable = (table: (typeof OWN_TABLES)[number]) => table as typeof app.settings;

const SAVE_TIMEOUT_MS = 45_000;

/**
 * Adds what is on the phone to an account, as an import does, and waits until the server has it.
 * Nothing is taken from the phone, so it can be tried again.
 */
export async function moveIntoAccount(phone: LibraryDb, account: LibraryDb) {
  // What the account has already. Without it everything would look new.
  await Promise.all(OWN_TABLES.map((table) => account.db.all(anyTable(table), { tier: "remote" })));
  await mergeLibrary({ db: account, incoming: toLibraryData(await readLibrary(phone)) });
  await write(account, async (tx) => {
    // The settings of the account win.
    if ((await tx.all(app.settings)).length > 0) return;
    for (const { id: _, ...row } of await phone.db.all(app.settings.where({ phone: null }))) {
      tx.insert(app.settings, row);
    }
  });
  await account.db.waitForSync({ timeoutMs: SAVE_TIMEOUT_MS });
}

/** Empties the phone's own store, once everything is in an account. */
export async function clearPhone(phone: LibraryDb) {
  for (const table of OWN_TABLES) {
    const rows = await phone.db.all(anyTable(table));
    await writeInParts(phone, rows.map((row) => (tx) => tx.delete(anyTable(table), row.id)));
  }
}
