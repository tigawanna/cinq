import type { Collection } from "@tanstack/db";
import type { LibraryMovieCollectionId, SavedMovieRef } from "#/types/movie";

type LibraryCollections = Record<LibraryMovieCollectionId, Collection<SavedMovieRef, number>>;

// Favorites and watchlist live only in this browser (wa-sqlite on OPFS).
// Sync to a backend comes later, once web moves to Firebase auth.
const DATABASE_NAME = "cinq.sqlite";

let collections: LibraryCollections | undefined;
let opening: Promise<LibraryCollections> | undefined;

async function openLibrary(): Promise<LibraryCollections> {
  const [{ createCollection }, persistenceModule] = await Promise.all([
    import("@tanstack/react-db"),
    import("@tanstack/browser-db-sqlite-persistence"),
  ]);
  const {
    BrowserCollectionCoordinator,
    createBrowserWASQLitePersistence,
    openBrowserWASQLiteOPFSDatabase,
    persistedCollectionOptions,
  } = persistenceModule;

  const database = await openBrowserWASQLiteOPFSDatabase({ databaseName: DATABASE_NAME });
  const coordinator = new BrowserCollectionCoordinator({ dbName: "cinq" });
  const persistence = createBrowserWASQLitePersistence({ database, coordinator });

  function libraryCollection(id: LibraryMovieCollectionId) {
    return createCollection(
      persistedCollectionOptions<SavedMovieRef, number>({
        id,
        getKey: (item) => item.movieId,
        persistence,
        gcTime: Number.POSITIVE_INFINITY,
      }),
    );
  }

  const opened: LibraryCollections = {
    favorites: libraryCollection("favorites"),
    watchlist: libraryCollection("watchlist"),
  };
  await Promise.all(Object.values(opened).map((collection) => collection.preload()));
  collections = opened;
  return opened;
}

/** Opens the local library once. Await it before reading `db.collections`. */
export function ensureDb(): Promise<LibraryCollections> {
  opening ??= openLibrary();
  return opening;
}

export const db = {
  get collections(): LibraryCollections {
    if (!collections) {
      throw new Error("Local library is not open yet: await ensureDb() first.");
    }
    return collections;
  },
};
