import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { AppDb } from "../collection";
import { mergeWatchlists } from "../rows/watchlist-rows";
import { BackupError, parseBackup, serializeBackup } from "./format";

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Writes every list to a file and opens the share sheet (Drive, Files, email…). */
export async function exportWatchlists(db: AppDb): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new BackupError("Sharing files isn't available on this device.");
  }
  const text = serializeBackup({
    lists: db.collections.watchlists.toArray,
    items: db.collections.watchlist_items.toArray,
  });
  const file = new File(Paths.cache, `cinq-watchlist-${new Date().toISOString().slice(0, 10)}.json`);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "Export lists",
  });
}

/** Lets the user pick an exported file and merges it in. Null when they cancel. */
export async function importWatchlists(db: AppDb) {
  // Any type: Drive and some file managers don't report .json as application/json.
  const picked = await File.pickFileAsync({ mimeTypes: "*/*" });
  if (picked.canceled) return null;
  const file = picked.result;
  if (file.size > MAX_FILE_BYTES) throw new BackupError("This isn't a Cinq watchlist file.");
  return mergeWatchlists({ db, incoming: parseBackup(await file.text()) });
}
