import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { BackupError, parseBackup, serializeBackup } from "./backup-format";
import { allWatchlistItems, mergeIntoWatchlist } from "./db";

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Writes the watchlist to a file and opens the share sheet (Drive, Files, email…). */
export async function exportWatchlist(): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new BackupError("Sharing files isn't available on this device.");
  }
  const text = serializeBackup(await allWatchlistItems());
  const file = new File(Paths.cache, `cinq-watchlist-${new Date().toISOString().slice(0, 10)}.json`);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "Export watchlist",
  });
}

/** Lets the user pick an exported file and merges it in. Null when they cancel. */
export async function importWatchlist() {
  // Any type: Drive and some file managers don't report .json as application/json.
  const picked = await File.pickFileAsync({ mimeTypes: "*/*" });
  if (picked.canceled) return null;
  const file = picked.result;
  if (file.size > MAX_FILE_BYTES) throw new BackupError("This isn't a Cinq watchlist file.");
  return mergeIntoWatchlist(parseBackup(await file.text()));
}
