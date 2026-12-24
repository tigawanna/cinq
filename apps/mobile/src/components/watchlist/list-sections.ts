import type { MovieRelease, ShowProgress } from "@/data-access-layer/event-sourced-sqlite/progress/progress-rows";
import type { WatchlistItem } from "@/data-access-layer/event-sourced/rows/watchlist-rows";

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

const HEADINGS = ["Ready to watch", "In theatres", "Coming up", "No date yet", "Watched"] as const;
type Heading = (typeof HEADINGS)[number];

function headingOf(row: ListRow): Heading {
  if (row.type === "tv") {
    switch (row.progress?.state) {
      case "ready":
        return "Ready to watch";
      case "upcoming":
        return "Coming up";
      case "finished":
        return "Watched";
      default:
        return "No date yet";
    }
  }
  if (row.progress?.is_watched) return "Watched";
  switch (row.progress?.state) {
    case "digital":
    case "released":
      return "Ready to watch";
    case "in_theatres":
      return "In theatres";
    case "coming":
      return "Coming up";
    default:
      return "No date yet";
  }
}

const nextDate = ({ type, progress }: ListRow) => (type === "tv" ? progress?.air_date : progress?.next_date) ?? "";

/** What you can watch first, then what is coming by date. Inside a heading the order of `rows` stays. */
export function listSections(rows: ListRow[]): ListSection[] {
  const byHeading = new Map<Heading, ListRow[]>(HEADINGS.map((heading) => [heading, []]));
  for (const row of rows) byHeading.get(headingOf(row))?.push(row);
  byHeading.get("Coming up")?.sort((a, b) => nextDate(a).localeCompare(nextDate(b)));
  return HEADINGS.map((title) => ({ title, data: byHeading.get(title) ?? [], isDone: title === "Watched" })).filter(
    (section) => section.data.length > 0,
  );
}
