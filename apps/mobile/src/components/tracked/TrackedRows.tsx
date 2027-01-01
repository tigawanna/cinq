import { useRouter } from "expo-router";
import { ProgressBar } from "@/components/progress/ProgressBar";
import { episodeRange } from "@/components/progress/release-text";
import { TickButton } from "@/components/progress/TickButton";
import { TitleRow } from "@/components/progress/TitleRow";
import { useProgressOf } from "@/data-access-layer/library/progress/queries";
import type { TrackedMovie, TrackedShow } from "@/data-access-layer/library/progress/tracked";
import { useToday } from "@/hooks/use-today";
import { t } from "@/locales/text";
import { trackedMovieText, trackedShowText } from "./tracked-sections";

export interface NextEpisode {
  showId: number;
  season: number;
  episode: number;
  /** Says that it was watched. */
  label: string;
}

/** A show you watched: how far you are, and a tick for the next episode once that is out. */
export function TrackedShowRow({ show, onTick }: { show: TrackedShow; onTick: (next: NextEpisode) => void }) {
  const router = useRouter();
  const today = useToday();
  const progress = useProgressOf(show.id);
  const title = show.title ?? t("tracked.noName");
  const { main, detail } = trackedShowText(show, progress, today);
  let next: NextEpisode | null = null;
  if (progress?.state === "ready" && progress.season !== null && progress.episode !== null) {
    const { season, episode } = progress;
    const label = t("progress.isWatched", { title: `${title} ${episodeRange(season, episode)}` });
    next = { showId: show.id, season, episode, label };
  }
  return (
    <TitleRow
      type="tv"
      id={show.id}
      title={title}
      posterPath={show.poster_path}
      main={main}
      detail={detail}
      onOpen={() => router.push({ pathname: "/show/[id]", params: { id: String(show.id), title } })}
      trailing={next ? <TickButton isOn={false} label={next.label} onPress={() => onTick(next)} /> : undefined}
    >
      {progress && next ? <ProgressBar value={progress.watched} total={progress.aired} /> : null}
    </TitleRow>
  );
}

/** A movie you watched. Its page has the tick to take that back. */
export function TrackedMovieRow({ movie }: { movie: TrackedMovie }) {
  return (
    <TitleRow
      type="movie"
      id={movie.id}
      title={movie.title ?? t("tracked.noName")}
      posterPath={movie.poster_path}
      {...trackedMovieText(movie)}
    />
  );
}
