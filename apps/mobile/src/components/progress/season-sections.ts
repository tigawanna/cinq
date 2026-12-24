import type { EpisodeRow, SeasonProgress } from "@/data-access-layer/event-sourced-sqlite/progress/progress-rows";

export interface SeasonSection {
  season: SeasonProgress;
  isOpen: boolean;
  /** Empty while the season is closed, or its episodes aren't on this phone yet. */
  data: EpisodeRow[];
}

/** Seasons with their episodes under them, only for the open ones. */
export function seasonSections(
  seasons: SeasonProgress[],
  episodes: EpisodeRow[],
  openSeasons: ReadonlySet<number>,
): SeasonSection[] {
  const bySeason = new Map<number, EpisodeRow[]>();
  for (const episode of episodes) {
    if (!openSeasons.has(episode.season)) continue;
    const rows = bySeason.get(episode.season);
    if (rows) rows.push(episode);
    else bySeason.set(episode.season, [episode]);
  }
  return seasons.map((season) => ({
    season,
    isOpen: openSeasons.has(season.season),
    data: bySeason.get(season.season) ?? [],
  }));
}
