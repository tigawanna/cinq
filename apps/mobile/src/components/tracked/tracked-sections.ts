import { episodeRange, showText } from "@/components/progress/release-text";
import { isDone, type ShowProgress } from "@/data-access-layer/library/progress/progress-rows";
import type { TrackedMovie, TrackedShow } from "@/data-access-layer/library/progress/tracked";
import { localToday, monthHeading } from "@/lib/calendar-date";
import { formatAgo } from "@/lib/format-ago";
import { t } from "@/locales/text";

export interface TrackedSection<Title> {
  title: string;
  data: Title[];
}

/** Under the month they were last watched in. `titles` are newest first, so those without a time come last. */
export function trackedSections<Title extends { watched_at: number }>(titles: Title[], today: string): TrackedSection<Title>[] {
  const sections: TrackedSection<Title>[] = [];
  for (const title of titles) {
    // Trakt writes 1970 when it doesn't know the time.
    const heading =
      title.watched_at === 0 ? t("tracked.noDate") : monthHeading(localToday(new Date(title.watched_at)), today);
    const last = sections.at(-1);
    if (last?.title === heading) last.data.push(title);
    else sections.push({ title: heading, data: [title] });
  }
  return sections;
}

const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
const ago = (time: number) => (time === 0 ? "" : formatAgo(time));

/** What you watched last, and what comes after it. `progress` is undefined until TMDB has told about the show. */
export function trackedShowText(show: TrackedShow, progress: ShowProgress | undefined, today: string) {
  const main = join(episodeRange(show.season, show.episode), ago(show.watched_at));
  // Of a show you stopped watching long ago, or finished, only what you watched is on this phone.
  const count = t("tracked.episodes", { count: show.watched });
  if (show.is_finished) return { main, detail: join(t("progress.finished"), count) };
  if (!progress || progress.state === "loading") return { main, detail: count };
  const now = showText(progress, today);
  if (isDone(progress)) return { main, detail: now.main };
  const { season, episode } = progress;
  // Nothing of it is out yet.
  if (season === null || episode === null) return { main, detail: now.detail };
  return { main, detail: join(t("tracked.next", { episode: episodeRange(season, episode) }), now.detail) };
}

export const trackedMovieText = ({ watched_at, release_date }: TrackedMovie) => ({
  main: watched_at === 0 ? t("common.watched") : t("tracked.watchedAgo", { ago: formatAgo(watched_at) }),
  detail: release_date?.slice(0, 4) ?? "",
});
