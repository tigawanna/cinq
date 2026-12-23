import { db, ensureDb } from "#/data-access-layer/tmdb/local-library-db";
import type { LibraryMovieCollectionId } from "#/types/movie";

export async function removeSavedMovie(
  collectionId: LibraryMovieCollectionId,
  movieId: number,
): Promise<void> {
  await ensureDb();
  await db.collections[collectionId].delete(movieId).when("settled");
}
