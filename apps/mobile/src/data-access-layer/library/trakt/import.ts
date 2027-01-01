import { File } from "expo-file-system";
import { t } from "@/locales/text";
import { BackupError, type LibraryData } from "../backup/format";
import type { LibraryDb } from "../database/database";
import { readLibrary, type Library } from "../library";
import { episodeKey, titleKey } from "../progress/keys";
import { readAccount } from "./api";
import { withTrakt } from "./connection";
import { readTraktExport, readTraktFiles, WATCHING_LIST_ID } from "./read-export";

const MAX_FILE_BYTES = 60 * 1024 * 1024;

/** What Trakt has and this library doesn't. */
export interface TraktPlan {
  data: LibraryData;
  skipped: number;
}

export function planImport(library: Library, { data, skipped }: TraktPlan): TraktPlan {
  const keys = new Set(library.items.map((item) => item.key));
  const saved = new Set(library.items.map((item) => titleKey(item.media_type, item.id)));
  const items = data.items.filter(
    // A show you follow already, in any list, doesn't have to be in "Watching" too.
    (item) => !keys.has(item.key) && !(item.list_id === WATCHING_LIST_ID && saved.has(titleKey("tv", item.id))),
  );
  const used = new Set(items.map((item) => item.list_id));
  return {
    skipped,
    data: {
      lists: data.lists.filter((list) => used.has(list.id)),
      items,
      watched_episodes: data.watched_episodes.filter(
        ({ show_id, season, episode }) =>
          !library.watchedEpisodes.get(show_id)?.has(episodeKey(show_id, season, episode)),
      ),
      watched_movies: data.watched_movies.filter(({ id }) => !library.watchedMovies.has(id)),
      muted_titles: [],
    },
  };
}

export const isEmptyPlan = ({ data }: TraktPlan) =>
  data.items.length + data.watched_episodes.length + data.watched_movies.length === 0;

/** Lets the user pick the ZIP, and says what it would add. Null when they cancel. */
export async function pickTraktExport(db: LibraryDb): Promise<TraktPlan | null> {
  // Any type: some file managers don't report a ZIP as one.
  const picked = await File.pickFileAsync({ mimeTypes: "*/*" });
  if (picked.canceled) return null;
  const file = picked.result;
  if (file.size > MAX_FILE_BYTES) throw new BackupError(t("trakt.fileTooLarge"));
  const found = readTraktExport(await file.bytes());
  return planImport(await readLibrary(db), found);
}

/** Reads the connected account, and says what it would add. `onRows` gets how many rows have been read. */
export const readTraktAccount = (db: LibraryDb, signal: AbortSignal, onRows: (count: number) => void) =>
  withTrakt(signal, async (api) => {
    const found = readTraktFiles(await readAccount(api, onRows));
    return planImport(await readLibrary(db), found);
  });
