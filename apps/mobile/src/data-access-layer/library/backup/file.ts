import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { t } from "@/locales/text";
import { BackupError, parseBackup, serializeBackup, type LibraryData } from "./format";

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Writes every list to a file and opens the share sheet (Drive, Files, email…). */
export async function exportWatchlists(library: LibraryData): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new BackupError(t("backup.sharingUnavailable"));
  }
  const text = serializeBackup(library);
  const file = new File(Paths.cache, `cinq-watchlist-${new Date().toISOString().slice(0, 10)}.json`);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: t("backup.exportLists"),
  });
}

/** Lets the user pick an exported file and hands it to `merge`. Null when they cancel. */
export async function importWatchlists<T>(merge: (incoming: LibraryData) => Promise<T>) {
  // Any type: Drive and some file managers don't report .json as application/json.
  const picked = await File.pickFileAsync({ mimeTypes: "*/*" });
  if (picked.canceled) return null;
  const file = picked.result;
  if (file.size > MAX_FILE_BYTES) throw new BackupError(t("backup.notWatchlistFile"));
  return merge(parseBackup(await file.text()));
}
