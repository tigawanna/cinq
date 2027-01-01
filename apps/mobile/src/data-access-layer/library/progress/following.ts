import type { CatalogueSeason } from "../database/tables";
import { localToday } from "@/lib/calendar-date";

/**
 * Which shows outside your lists you are in the middle of, so that the calendar and alerts include them.
 * Everything else you ever watched is only in Tracked.
 */

export const TWO_YEARS = 2 * 365 * 24 * 3_600_000;

interface StartedShow {
  /** At least one. */
  watched: Iterable<{ season: number; watched_at: number }>;
  seasons: readonly Pick<CatalogueSeason, "season" | "episode_count" | "air_date">[];
  /** As TMDB writes it. */
  status: string | null | undefined;
  now?: number;
}

/** What was watched next to what there is. Specials don't count. */
function compare({ watched, seasons, status }: StartedShow) {
  const counts = new Map<number, number>();
  let last = 0;
  for (const { season, watched_at } of watched) {
    counts.set(season, (counts.get(season) ?? 0) + 1);
    last = Math.max(last, watched_at);
  }
  const real = seasons.filter((season) => season.season > 0 && season.episode_count > 0);
  const hasSeen = ({ season, episode_count }: (typeof real)[number]) => (counts.get(season) ?? 0) >= episode_count;
  const isOver = status === "Ended" || status === "Canceled";
  return { last, real, hasSeen, isFinished: isOver && real.length > 0 && real.every(hasSeen) };
}

/** You have seen all of it and no more will come. Also knows that of a show whose episodes are not on this phone. */
export const isFinished = (show: StartedShow) => compare(show).isFinished;

/**
 * You watched it in the last two years or had seen all there was, and more can come. A show you stopped
 * watching years ago is left out, and so is one that is over once you have seen it all.
 */
export function isInTheMiddle({ now = Date.now(), ...show }: StartedShow): boolean {
  const { last, real, hasSeen, isFinished: isDone } = compare(show);
  if (isDone) return false;
  if (last > now - TWO_YEARS) return true;
  // Trakt writes 1970 when it doesn't know the time.
  const lastDay = localToday(new Date(last === 0 ? now : last));
  return real.filter(({ air_date }) => air_date !== null && air_date <= lastDay).every(hasSeen);
}
