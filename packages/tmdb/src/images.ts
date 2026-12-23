export const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

/** TMDB image CDN url. Images need no key. */
export function tmdbImageUrl(path: string | null | undefined, size = "w500"): string | null {
  return path ? `${TMDB_IMAGE_BASE}/${size}${path}` : null;
}
