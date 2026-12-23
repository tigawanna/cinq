import { useLocalLibrary } from "#/data-access-layer/tmdb/local-library-provider";
import {
  movieBasicCollection,
  movieDetailCollection,
  movieRecommendationsCollection,
  moviesCollection,
} from "#/data-access-layer/tmdb/query-collection";
import { MovieLibraryActions } from "#/features/movies/components/MovieLibraryActions";
import { MovieDetails, MovieDetailsBackButton } from "#/features/movies/components/MovieDetails";
import { MovieRecommendations } from "#/features/movies/components/MovieRecommendations";
import { mapTmdbMovie } from "#/utils/tmdb-images";
import { withViewTransition } from "#/utils/viewTransition";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { eq, useLiveQuery } from "@tanstack/react-db";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AlertCircle, Loader } from "lucide-react";

export const Route = createFileRoute("/_app/browse/movie/$movieId")({
  component: MovieDetailsPage,
  ssr: false,
});

function MovieDetailsPage() {
  const library = useLocalLibrary();
  const { movieId } = Route.useParams();
  const router = useRouter();
  const id = Number(movieId);

  const { data: basicRows } = useLiveQuery((q) =>
    q.from({ movie: movieBasicCollection }).where(({ movie }) => eq(movie.id, id)),
  );

  const { data: browseRows } = useLiveQuery((q) =>
    q.from({ movie: moviesCollection }).where(({ movie }) => eq(movie.id, id)),
  );

  const { data: recommendationRows } = useLiveQuery((q) =>
    q.from({ movie: movieRecommendationsCollection }).where(({ movie }) => eq(movie.id, id)),
  );

  const {
    data: detailRows,
    isLoading: isDetailLoading,
    isLoadingError,
    isSyncError,
  } = useLiveQuery((q) =>
    q.from({ movie: movieDetailCollection }).where(({ movie }) => eq(movie.id, id)),
  );
  // Initial load failed, or a refetch failed while older rows are still shown.
  const isDetailError = isLoadingError || isSyncError;

  const { data: favoriteRows } = useLiveQuery((q) =>
    q.from({ favorite: library.favorites }).where(({ favorite }) => eq(favorite.movieId, id)),
  );

  const { data: watchlistRows } = useLiveQuery((q) =>
    q.from({ watchlist: library.watchlist }).where(({ watchlist }) => eq(watchlist.movieId, id)),
  );

  // First available source wins: cached basic → browse → recommendations → freshly fetched detail.
  const summaryRow =
    basicRows.at(0) ?? browseRows.at(0) ?? recommendationRows.at(0) ?? detailRows.at(0);
  // Full-page spinner only when nothing to show yet and the detail fetch is in flight.
  const showPageLoader = summaryRow == null && isDetailLoading;

  function goBack() {
    withViewTransition(() => {
      router.history.back();
    });
  }

  if (!Number.isFinite(id)) {
    return (
      <Empty className="my-12 rounded-2xl border border-border bg-card">
        <EmptyHeader>
          <EmptyTitle>Invalid movie</EmptyTitle>
          <EmptyDescription>This link does not point to a valid film.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (showPageLoader) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (summaryRow == null) {
    return (
      <Empty className="my-12 rounded-2xl border border-border bg-card">
        <EmptyHeader>
          {isDetailError ? (
            <EmptyMedia variant="icon">
              <AlertCircle />
            </EmptyMedia>
          ) : null}
          <EmptyTitle>Could not load movie</EmptyTitle>
          <EmptyDescription>
            {isDetailError ? "We could not load this film." : "This film could not be found."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const movie = mapTmdbMovie(summaryRow);
  const isFavorite = favoriteRows.at(0) != null;
  const isWatchlisted = watchlistRows.at(0) != null;

  return (
    <>
      <MovieDetails
        movie={movie}
        movieId={id}
        backAction={
          <MovieDetailsBackButton onClick={goBack}>Back to browse</MovieDetailsBackButton>
        }
        libraryActions={
          <MovieLibraryActions
            movie={movie}
            isFavorite={isFavorite}
            isWatchlisted={isWatchlisted}
          />
        }
      />
      <MovieRecommendations movieId={id} />
    </>
  );
}
