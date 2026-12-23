import { removeSavedMovie } from "#/data-access-layer/tmdb/remove-saved-movie";
import type { LibraryMovieCollectionId } from "#/types/movie";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { X } from "lucide-react";
import { useState, type MouseEvent } from "react";

interface SavedMovieRemoveButtonProps {
  movieId: number;
  collectionId: LibraryMovieCollectionId;
  kind: "favorite" | "watchlist";
  className?: string;
}

export function SavedMovieRemoveButton({
  movieId,
  collectionId,
  kind,
  className,
}: SavedMovieRemoveButtonProps) {
  const [pending, setPending] = useState(false);
  const label = kind === "favorite" ? "Remove from favorites" : "Remove from watchlist";

  async function handleRemove(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setPending(true);

    try {
      await removeSavedMovie(collectionId, movieId);
    } finally {
      setPending(false);
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        disabled={pending}
        aria-label={label}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/70 disabled:opacity-60",
          className,
        )}
        onClick={(event) => {
          void handleRemove(event);
        }}
      >
        <X className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}
