import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_LIST_VIEW, viewList } from "@/components/watchlist/list-view-options";
import type { WatchlistItem } from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { formatAgo } from "@/lib/format-ago";

const item = (title: string, rest: Partial<WatchlistItem>) =>
  ({ title, media_type: "movie", release_date: null, vote_average: null, added_at: 0, ...rest }) as WatchlistItem;
const items = [
  item("Amélie", { added_at: 1, release_date: "2001-04-25", vote_average: 7.9 }),
  item("Severance", { added_at: 3, media_type: "tv", release_date: "2022-02-17", vote_average: 8.4 }),
  item("Dune", { added_at: 2, release_date: "2021-09-15" }),
];
const titles = (...args: Parameters<typeof viewList>) => viewList(...args).map((row) => row.title);

describe("viewList", () => {
  it("sorts, and puts titles without a year or rating last", () => {
    expect(titles(items, DEFAULT_LIST_VIEW, "")).toEqual(["Severance", "Dune", "Amélie"]);
    expect(titles(items, { show: "all", sort: "title" }, "")).toEqual(["Amélie", "Dune", "Severance"]);
    expect(titles(items, { show: "all", sort: "rating" }, "")).toEqual(["Severance", "Amélie", "Dune"]);
  });

  it("starts with what you can watch now, else the newest", () => {
    expect(DEFAULT_LIST_VIEW.sort).toBe("next");
  });

  it("filters by type and searches without caring about accents", () => {
    expect(titles(items, { show: "tv", sort: "added" }, "")).toEqual(["Severance"]);
    expect(titles(items, DEFAULT_LIST_VIEW, " amelie ")).toEqual(["Amélie"]);
  });
});

it("formatAgo", () => {
  const now = new Date(2026, 11, 23, 10).getTime();
  const ago = (days: number, hours = 0) => formatAgo(new Date(2026, 11, 23 - days, 10 - hours).getTime(), now);
  expect([ago(0), ago(0, 2), ago(1), ago(3), ago(8), ago(20)]).toEqual([
    "Just now",
    "2h ago",
    "Yesterday",
    "3 days ago",
    "Last week",
    "2 weeks ago",
  ]);
});
