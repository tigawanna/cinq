import { expect, it, vi } from "vite-plus/test";
import { announcedRow, calendarSections, movieRow, seasonRow } from "@/components/calendar/calendar-rows";
import { movieText, showText } from "@/components/progress/release-text";
import { listSections, type ListRow } from "@/components/watchlist/list-sections";
import type { MovieRelease, SeasonRun, ShowProgress } from "@/data-access-layer/library/progress/progress-rows";
import { releaseDates } from "@/data-access-layer/tmdb/collections";
import { DEFAULT_FEEDS, releaseOptions, withRelease } from "@/store/discover-store";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock("@/data-access-layer/tmdb/api", () => ({}));

const TODAY = "2027-01-15";

const show = (facts: Partial<ShowProgress>): ShowProgress => ({
  id: 1,
  title: "Show",
  poster_path: null,
  state: "ready",
  aired: 8,
  watched: 3,
  season: 2,
  episode: 4,
  episode_name: "The Return",
  air_date: "2027-01-10",
  last_episode_that_day: 4,
  ...facts,
});

const movie = (facts: Partial<MovieRelease>): MovieRelease => ({
  id: 1,
  title: "Movie",
  poster_path: null,
  state: "announced",
  is_watched: false,
  theatrical_date: null,
  theatrical_country: null,
  digital_date: null,
  digital_country: null,
  first_date: null,
  next_date: null,
  ...facts,
});

it("says where you are in a show", () => {
  const text = (facts: Partial<ShowProgress>) => Object.values(showText(show(facts), TODAY)).join(" | ");
  expect(text({})).toBe("S2 E4 · The Return | 5 to watch");
  expect(text({ episode_name: "Episode 4" })).toBe("S2 E4 | 5 to watch");
  expect(text({ state: "upcoming", air_date: "2027-01-16", last_episode_that_day: 8 })).toBe(
    "S2 E4–E8 | Tomorrow",
  );
  expect(text({ state: "upcoming", air_date: "2027-01-23" })).toBe("S2 E4 · The Return | Saturday 23 Jan");
  expect(text({ state: "waiting", air_date: null })).toBe("S2 E4 | No date yet");
  expect(text({ state: "waiting", season: null, episode: null })).toBe("You're up to date | Nothing new is announced");
  expect(text({ state: "finished", watched: 1 })).toBe("Finished | 1 episode");
});

it("says how a movie comes out, and whose date it is", () => {
  const text = (facts: Partial<MovieRelease>) => Object.values(movieText(movie(facts), TODAY, "KE")).join(" | ");
  const theatres = { theatrical_date: "2027-02-14", theatrical_country: "US", next_date: "2027-02-14" };
  expect(text({ state: "coming", ...theatres })).toBe("In theatres 14 Feb (US) | In 30 days");
  expect(text({ state: "coming", ...theatres, theatrical_country: "KE" })).toBe("In theatres 14 Feb | In 30 days");
  expect(text({ state: "coming", next_date: "2028-01-01", first_date: "2028-01-01" })).toBe(
    "Out 1 Jan 2028 | In 351 days",
  );
  expect(
    text({ state: "in_theatres", theatrical_date: "2027-01-02", digital_date: "2027-03-01", digital_country: "KE" }),
  ).toBe("In theatres since 2 Jan | On digital 1 Mar");
  expect(text({ state: "digital", digital_date: "2026-12-01", digital_country: "KE" })).toBe(
    "On digital since 1 Dec 2026 | ",
  );
  expect(text({})).toBe("Announced | No date yet");
});

const listRow = (progress: ShowProgress | MovieRelease, id: number) => {
  const type = "aired" in progress ? "tv" : "movie";
  return { item: { id, media_type: type }, type, progress } as ListRow;
};

it("puts what you can watch first, shows and movies together", () => {
  const rows = [
    movie({ state: "digital", is_watched: true }),
    movie({ state: "coming", next_date: "2027-02-20" }),
    show({ state: "upcoming", air_date: "2027-01-20" }),
    movie({ state: "in_theatres" }),
    movie({}),
    show({ state: "finished" }),
    movie({ state: "released" }),
    show({}),
    show({ state: "waiting" }),
  ].map((progress, index) => listRow(progress, index + 1));
  const sections = listSections(rows);
  expect(sections.map(({ title, data, isDone }) => [title, data.map((row) => row.item.id), isDone])).toEqual([
    ["Ready to watch", [7, 8], false],
    ["In theatres", [4], false],
    ["Coming up", [3, 2], false],
    ["No date yet", [5, 9], false],
    ["Watched", [1, 6], true],
  ]);
  expect(listSections([])).toEqual([]);
});

const run = (facts: Partial<SeasonRun>): SeasonRun => ({
  show_id: 1,
  title: "Show",
  poster_path: null,
  season: 2,
  episode_count: 8,
  state: "ended",
  start_date: "2026-11-14",
  last_date: "2027-01-02",
  is_open: false,
  next_date: null,
  next_first: null,
  next_last: null,
  ...facts,
});

it("says how a season airs", () => {
  const text = (facts: Partial<SeasonRun>) => {
    const { status, main, detail } = seasonRow(run(facts), TODAY);
    return [status, main, detail].join(" | ");
  };
  expect(text({})).toBe("Finished airing | Season 2 · 14 Nov 2026 – 2 Jan | 8 episodes");
  const next = { next_date: "2027-01-16", next_first: 5, next_last: 5 };
  expect(text({ state: "running", last_date: "2027-02-06", ...next })).toBe(
    "Running now | Season 2 · 14 Nov 2026 – 6 Feb | S2 E5 · Tomorrow",
  );
  expect(text({ state: "running", is_open: true })).toBe(
    "Running now | Season 2 · From 14 Nov 2026 | Next episode: no date yet",
  );
  const back = { next_date: "2027-06-25", next_first: 13, next_last: 13 };
  expect(text({ state: "returning", last_date: "2027-08-01", ...back })).toBe(
    "In 161 days | Season 2 · Back 25 Jun | S2 E13",
  );
  expect(text({ state: "coming", start_date: "2027-01-20", last_date: "2027-01-20", episode_count: 1 })).toBe(
    "In 5 days | Season 2 · 20 Jan | 1 episode",
  );
});

it("says how a movie comes out in the calendar", () => {
  const text = (facts: Partial<MovieRelease>) => {
    const row = movieRow(movie(facts), TODAY, "KE");
    return row && [row.date, row.status, row.main, row.detail].join(" | ");
  };
  const theatres = { theatrical_date: "2027-01-02", theatrical_country: "US" };
  expect(text({ state: "in_theatres", ...theatres, digital_date: "2027-03-01", digital_country: "KE" })).toBe(
    "2027-01-02 | In theatres now | In theatres 2 Jan (US) | On digital 1 Mar",
  );
  expect(text({ state: "coming", digital_date: "2027-01-16", next_date: "2027-01-16", first_date: "2026-01-01" })).toBe(
    "2027-01-16 | Tomorrow | On digital 16 Jan | ",
  );
  expect(text({ state: "released", first_date: "2026-12-30" })).toBe("2026-12-30 | Released | Out 30 Dec 2026 | ");
  expect(text({})).toBeNull();
});

it("lists the calendar by month, and leaves out what is long over", () => {
  const rows = [
    run({ show_id: 1, state: "coming", start_date: "2027-07-01", last_date: "2027-08-01" }),
    run({ show_id: 2, state: "ended", start_date: "2025-07-01", last_date: "2025-08-01" }),
    run({ show_id: 3, state: "running", start_date: "2025-09-01", last_date: "2027-03-01" }),
    run({ show_id: 4, state: "ended", start_date: "2027-01-02", last_date: "2027-01-09" }),
    run({ show_id: 5, state: "returning", start_date: "2025-03-01", last_date: "2028-02-01", next_date: "2028-02-01", next_first: 9 }),
  ].map((season) => seasonRow(season, TODAY));
  rows.unshift(announcedRow({ show_id: 6, title: "Show", poster_path: null, season: 5 }));
  const months = (showOlder: boolean) =>
    calendarSections(rows, TODAY, showOlder).sections.map((month) => [month.title, month.isThisMonth]);
  expect(calendarSections(rows, TODAY, false).olderCount).toBe(1);
  expect(months(false)).toEqual([
    ["September 2025", false],
    ["January", true],
    ["July", false],
    ["February 2028", false],
    ["No date yet", false],
  ]);
  expect(months(true)[0]).toEqual(["July 2025", false]);
});

it("turns the release filter into dates, from the day after today", () => {
  expect(releaseDates("released", TODAY)).toEqual({});
  expect(releaseDates("theatres", TODAY)).toEqual({
    in_theatres: true,
    released_from: "2026-11-16",
    released_until: TODAY,
  });
  expect(releaseDates("digital", TODAY)).toEqual({ on_digital: true });
  expect(releaseDates("next_30_days", TODAY)).toEqual({ released_from: "2027-01-16", released_until: "2027-02-14" });
  expect(releaseDates("this_year", TODAY)).toEqual({ released_from: "2027-01-16", released_until: "2027-12-31" });
  expect(releaseDates("next_year", TODAY)).toEqual({ released_from: "2028-01-01", released_until: "2028-12-31" });
  expect(releaseDates("all_upcoming", TODAY)).toEqual({ released_from: "2027-01-16" });
});

it("changes to a sort that makes sense for titles that aren't out", () => {
  const rated = { ...DEFAULT_FEEDS.movie, sort_by: "vote_average.desc" as const, vote_count_gte: 100, with_genres: "18" };
  const upcoming = withRelease("movie", rated, "next_year");
  expect(upcoming).toMatchObject({ sort_by: "popularity.desc", vote_count_gte: 0, with_genres: "18" });
  const soonest = { ...upcoming, sort_by: "primary_release_date.asc" as const };
  expect(withRelease("movie", soonest, "this_year").sort_by).toBe("primary_release_date.asc");
  expect(withRelease("movie", soonest, "released").sort_by).toBe("primary_release_date.desc");
  // Both are out now, so the sort and the votes stay.
  expect(withRelease("movie", rated, "digital")).toEqual({ ...rated, release: "digital" });
  expect(releaseOptions("movie", TODAY).map((option) => option.value)).toEqual(
    expect.arrayContaining(["theatres", "digital"]),
  );
  expect(releaseOptions("tv", TODAY).map((option) => option.value)).not.toContain("digital");
  expect(releaseOptions("tv", TODAY).map((option) => option.value)).not.toContain("theatres");
});
