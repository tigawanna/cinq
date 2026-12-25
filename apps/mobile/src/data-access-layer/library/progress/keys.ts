import type { MediaType } from "@cinq/tmdb";

export const titleKey = (type: MediaType, id: number) => `${type}:${id}`;
export const seasonKey = (showId: number, season: number) => `tv:${showId}:s${season}`;
export const episodeKey = (showId: number, season: number, episode: number) =>
  `${seasonKey(showId, season)}:e${episode}`;
