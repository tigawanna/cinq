import { File } from "expo-file-system";
import { BackupError, type LibraryData } from "../backup/format";
import type { LibraryDb } from "../jazz";
import { readLibrary, type Library } from "../library";
import { episodeKey, titleKey } from "../progress/keys";
import { mergeLibrary } from "../watchlist-rows";
import { readTraktExport, WATCHING_LIST_ID } from "./read-export";

const MAX_FILE_BYTES = 60 * 1024 * 1024;

/** What an export has and this library doesn't. */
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
  if (file.size > MAX_FILE_BYTES) throw new BackupError("This file is too large to be a Trakt export.");
  const found = readTraktExport(await file.bytes());
  return planImport(await readLibrary(db), found);
}

const EPISODES_AT_ONCE = 1000;

/**
 * Adds it in parts, because one large change would keep the app busy for a long time. The lists come
 * first. When it stops halfway, importing the same file again adds the rest.
 */
export async function runImport(db: LibraryDb, { data }: TraktPlan, onProgress: (done: number) => void) {
  const { watched_episodes, ...rest } = data;
  const total = data.items.length + data.watched_movies.length + watched_episodes.length;
  let done = total - watched_episodes.length;
  await mergeLibrary({ db, incoming: { ...rest, watched_episodes: [] } });
  onProgress(done / total);
  const nothing: LibraryData = { lists: [], items: [], watched_episodes: [], watched_movies: [], muted_titles: [] };
  for (let start = 0; start < watched_episodes.length; start += EPISODES_AT_ONCE) {
    const part = watched_episodes.slice(start, start + EPISODES_AT_ONCE);
    await mergeLibrary({ db, incoming: { ...nothing, watched_episodes: part } });
    done += part.length;
    onProgress(done / total);
  }
}
