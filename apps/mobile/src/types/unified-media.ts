import type { MediaDetails, MediaSummary, MediaType } from "@/data-access-layer/tmdb/types";

export type { MediaType } from "@/data-access-layer/tmdb/types";

/** Anything with the shared TMDB summary fields (summaries, details, rows). */
export type MediaLike = Pick<MediaSummary, "id" | "media_type" | "poster_path" | "backdrop_path"> & {
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  overview?: string;
};

export type PosterSize = "w92" | "w154" | "w185" | "w342" | "w500" | "w780" | "original";
export type BackdropSize = "w300" | "w780" | "w1280" | "original";
export type ProfileSize = "w45" | "w185" | "h632" | "original";

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

export function tmdbImageUrl(path: string | null | undefined, size: string): string | null {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function getPosterUrl(path: string | null | undefined, size: PosterSize = "w342") {
  return tmdbImageUrl(path, size);
}

export function getBackdropUrl(path: string | null | undefined, size: BackdropSize = "w780") {
  return tmdbImageUrl(path, size);
}

export function getProfileUrl(path: string | null | undefined, size: ProfileSize = "w185") {
  return tmdbImageUrl(path, size);
}

export function getDisplayTitle(item: MediaLike | MediaDetails): string {
  return ("title" in item ? item.title : undefined) ?? ("name" in item ? item.name : undefined) ?? "Untitled";
}

export function getReleaseDate(item: MediaLike | MediaDetails): string | undefined {
  const date =
    ("release_date" in item ? item.release_date : undefined) ??
    ("first_air_date" in item ? item.first_air_date : undefined);
  return date || undefined;
}

export function getReleaseYear(item: MediaLike | MediaDetails): string | undefined {
  return getReleaseDate(item)?.slice(0, 4);
}

export function getMediaTypeLabel(type: MediaType): string {
  return type === "movie" ? "Movie" : "TV";
}

export function formatRating(vote: number | undefined): string | undefined {
  if (vote === undefined || !Number.isFinite(vote) || vote <= 0) return undefined;
  return vote.toFixed(1);
}

export function formatRuntime(minutes: number | null | undefined): string | undefined {
  if (!minutes || minutes <= 0) return undefined;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
