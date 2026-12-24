import type { MediaType } from "@cinq/tmdb";
import type { WatchlistItem } from "@/data-access-layer/event-sourced/rows/watchlist-rows";

export const LIST_SORTS = [
  { value: "next", label: "What's next" },
  { value: "added", label: "Recently added" },
  { value: "title", label: "Title A–Z" },
  { value: "year", label: "Release year" },
  { value: "rating", label: "Rating" },
] as const;

export type ListSort = (typeof LIST_SORTS)[number]["value"];

export interface ListView {
  show: "all" | MediaType;
  sort: ListSort;
}

export const DEFAULT_LIST_VIEW: ListView = { show: "all", sort: "next" };

/** How many filters are not as they start. */
export const changedCount = (view: ListView) =>
  Number(view.show !== DEFAULT_LIST_VIEW.show) + Number(view.sort !== DEFAULT_LIST_VIEW.sort);

export const countTitles = (count: number) => `${count} title${count === 1 ? "" : "s"}`;

/** Lower case and without accents, so "amelie" finds "Amélie". */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const COMPARE: Record<ListSort, (a: WatchlistItem, b: WatchlistItem) => number> = {
  // Newest first; `listSections` then puts what you can watch now on top.
  next: (a, b) => b.added_at - a.added_at,
  added: (a, b) => b.added_at - a.added_at,
  title: (a, b) => a.title.localeCompare(b.title),
  year: (a, b) => (b.release_date ?? "").localeCompare(a.release_date ?? ""),
  rating: (a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0),
};

/** The titles of a list that match the search and filters, sorted. */
export function viewList(items: WatchlistItem[], { show, sort }: ListView, search: string): WatchlistItem[] {
  const wanted = plain(search.trim());
  return items
    .filter((item) => (show === "all" || item.media_type === show) && plain(item.title).includes(wanted))
    .sort(COMPARE[sort]);
}
