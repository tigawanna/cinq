import type { Movie, SavedMovieRef } from "#/types/movie";

export function toSavedRef(movie: Movie): SavedMovieRef {
  return {
    movieId: movie.id,
    title: movie.title,
    posterPath: movie.posterPath,
    addedAt: new Date().toISOString(),
  };
}
