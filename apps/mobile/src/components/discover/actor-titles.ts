import type { MediaResult, MediaType } from "@cinq/tmdb";
import { t } from "@/locales/text";
import { getReleaseDate } from "@/types/unified-media";

export interface ActorView {
  show: "all" | MediaType;
  sort: "known" | "newest" | "rating";
}

export const DEFAULT_ACTOR_VIEW: ActorView = { show: "all", sort: "known" };

export const ACTOR_SORTS: { value: ActorView["sort"]; label: string }[] = [
  { value: "known", label: t("discover.bestKnown") },
  { value: "newest", label: t("discover.newest") },
  { value: "rating", label: t("discover.topRated") },
];

export const changedActorFilters = (view: ActorView) =>
  Number(view.show !== DEFAULT_ACTOR_VIEW.show) + Number(view.sort !== DEFAULT_ACTOR_VIEW.sort);

/** With fewer votes, one fan's 10 would top the list. */
const MIN_VOTES_FOR_RATING = 50;

const byVotes = (a: MediaResult, b: MediaResult) => b.vote_count - a.vote_count;

const COMPARE: Record<ActorView["sort"], (a: MediaResult, b: MediaResult) => number> = {
  known: byVotes,
  // Without a date it isn't planned yet, and goes last.
  newest: (a, b) => (getReleaseDate(b) ?? "").localeCompare(getReleaseDate(a) ?? "") || byVotes(a, b),
  rating: (a, b) => ratingOf(b) - ratingOf(a) || byVotes(a, b),
};

const ratingOf = (title: MediaResult) => (title.vote_count >= MIN_VOTES_FOR_RATING ? title.vote_average : 0);

/** An actor's movies and shows, narrowed and sorted. */
export function actorTitles(titles: readonly MediaResult[], { show, sort }: ActorView): MediaResult[] {
  return titles.filter((title) => show === "all" || title.media_type === show).sort(COMPARE[sort]);
}
