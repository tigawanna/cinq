import { isDone, type MovieRelease, type ShowProgress } from "@/data-access-layer/library/progress/progress-rows";
import type { WatchlistItem } from "@/data-access-layer/library/lists";
import { t } from "@/locales/text";

/** A title in a list, with where you are in it. */
export type ListRow = { item: WatchlistItem } & (
  | { type: "tv"; progress: ShowProgress | undefined }
  | { type: "movie"; progress: MovieRelease | undefined }
);

export interface ListSection {
  title: string;
  data: ListRow[];
  /** Starts closed: what you are done with. */
  isDone: boolean;
}

const HEADINGS = {
  ready: t("lists.readyToWatch"),
  in_theatres: t("release.inTheatresHeading"),
  coming: t("release.comingUp"),
  no_date: t("release.noDateYet"),
  watched: t("common.watched"),
};
type Heading = keyof typeof HEADINGS;
const ORDER = Object.keys(HEADINGS) as Heading[];

function headingOf(row: ListRow): Heading {
  if (row.type === "tv") {
    if (row.progress && isDone(row.progress)) return "watched";
    switch (row.progress?.state) {
      case "ready":
        return "ready";
      case "upcoming":
        return "coming";
      default:
        return "no_date";
    }
  }
  if (row.progress?.is_watched) return "watched";
  switch (row.progress?.state) {
    case "digital":
    case "released":
      return "ready";
    case "in_theatres":
      return "in_theatres";
    case "coming":
      return "coming";
    default:
      return "no_date";
  }
}

const nextDate = ({ type, progress }: ListRow) => (type === "tv" ? progress?.air_date : progress?.next_date) ?? "";

/** In the order of `rows`, with what you are done with below the rest. */
export function splitWatched(rows: ListRow[]): ListSection[] {
  const isWatched = (row: ListRow) => headingOf(row) === "watched";
  return [
    { title: "", data: rows.filter((row) => !isWatched(row)), isDone: false },
    { title: HEADINGS.watched, data: rows.filter(isWatched), isDone: true },
  ].filter((section) => section.data.length > 0);
}

/** What you can watch first, then what is coming by date. Inside a heading the order of `rows` stays. */
export function listSections(rows: ListRow[]): ListSection[] {
  const byHeading = new Map<Heading, ListRow[]>(ORDER.map((heading) => [heading, []]));
  for (const row of rows) byHeading.get(headingOf(row))?.push(row);
  byHeading.get("coming")?.sort((a, b) => nextDate(a).localeCompare(nextDate(b)));
  return ORDER.map((heading) => ({
    title: HEADINGS[heading],
    data: byHeading.get(heading) ?? [],
    isDone: heading === "watched",
  })).filter((section) => section.data.length > 0);
}
