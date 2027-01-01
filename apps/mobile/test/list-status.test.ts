import type { ShowEpisodes, TvDetails } from "@cinq/tmdb";
import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { storeTitle } from "@/data-access-layer/library/progress/catalogue-rows";
import { setEpisodeWatched, setMovieWatched, setSeasonWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, mergeLibrary, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { openPhone, type Phone } from "./fake-sqlite";

let phone: Phone;
beforeEach(async () => void (phone = await openPhone()));
afterEach(() => phone.close());

const images = { poster_path: null, backdrop_path: null };
const heat = { id: 949, media_type: "movie" as const, title: "Heat", ...images };
const severance = { id: 95396, media_type: "tv" as const, name: "Severance", ...images };
const nothing = { lists: [], items: [], watched_episodes: [], watched_movies: [], muted_titles: [] };
const seen = (episodes: number[], season = 1) =>
  episodes.map((episode) => ({ show_id: severance.id, season, episode, watched_at: episode * 1000 }));

/** What TMDB says: a date for each episode of each season. */
async function storeShow(seasons: Record<number, string[]>) {
  const entries = Object.entries(seasons).map(([number, dates]) => ({ season_number: Number(number), dates }));
  const details = {
    ...severance,
    vote_average: 8,
    status: "Returning Series",
    seasons: entries.map(({ season_number, dates }) => ({
      season_number,
      name: `Season ${season_number}`,
      episode_count: dates.length,
      air_date: dates[0] ?? null,
    })),
  } as unknown as TvDetails;
  const episodes = {
    id: severance.id,
    seasons: entries.map(({ season_number, dates }) => ({
      season_number,
      episodes: dates.map((air_date, index) => ({ episode_number: index + 1, name: "", air_date, runtime: 50 })),
    })),
  } as unknown as ShowEpisodes;
  await storeTitle({ db: phone.db, details, episodes, region: "KE" });
}
const OUT = "2022-02-18";
const LATER = "2999-01-01";

const list = (media: typeof heat | typeof severance, name = "Weekend") => createWatchlist({ db: phone.db, name, media });
const statuses = async () => (await phone.db.rows("list_items")).map((item) => item.status);
const tick = (episode: number, watched = true, season = 1) =>
  setEpisodeWatched({ db: phone.db, showId: severance.id, season, episode, watched });

it("ticks a movie in every list that has it, and unticks it again", async () => {
  await list(heat);
  await list(heat, "Crime");
  await setMovieWatched({ db: phone.db, id: heat.id, watched: true });
  expect(await statuses()).toEqual(["watched", "watched"]);
  await setMovieWatched({ db: phone.db, id: heat.id, watched: false });
  expect(await phone.db.rows("list_items")).toMatchObject([
    { status: null, status_at: null },
    { status: null, status_at: null },
  ]);
});

it("is done with a show once every episode that is out was watched", async () => {
  await storeShow({ 0: [OUT], 1: [OUT, OUT], 2: [OUT, LATER] });
  await list(severance);
  await tick(1);
  expect(await statuses()).toEqual(["watching"]);
  await setSeasonWatched({ db: phone.db, showId: severance.id, season: 1, today: "2026-12-25", watched: true });
  expect(await statuses()).toEqual(["watching"]);
  // Not the special, and not the one that isn't out.
  await tick(1, true, 2);
  expect(await statuses()).toEqual(["watched"]);
  await tick(1, false, 2);
  expect(await statuses()).toEqual(["watching"]);
});

it("isn't done with a show while the episodes of a season are not known yet", async () => {
  await list(severance);
  await tick(1);
  expect(await statuses()).toEqual(["watching"]);
  await storeShow({ 1: [OUT] });
  expect(await statuses()).toEqual(["watched"]);
});

it("knows a title that was watched before it was put in a list", async () => {
  await setMovieWatched({ db: phone.db, id: heat.id, watched: true });
  await list(heat);
  expect(await statuses()).toEqual(["watched"]);
});

it("doesn't take back what another phone said, unless someone unticks it here", async () => {
  await storeShow({ 1: [OUT, OUT, OUT] });
  const { id } = await list(severance);
  // As it arrives from a phone that has seen all of it. This one knows of no episode.
  await phone.db.write((tx) => tx.run("list_items", "UPDATE list_items SET status = 'watched', status_at = 5"));
  await storeShow({ 1: [OUT, OUT, OUT, OUT] });
  await mergeLibrary({ db: phone.db, incoming: { ...nothing, watched_episodes: seen([1]) } });
  await toggleInList({ db: phone.db, media: heat, listId: id });
  expect(await statuses()).toContain("watched");
  await tick(1, false);
  expect(await statuses()).not.toContain("watched");
});

it("follows Trakt, which has all of the history", async () => {
  await storeShow({ 1: [OUT, OUT] });
  await list(severance);
  const fromTrakt = (episodes: number[], season = 1) =>
    mergeLibrary({ db: phone.db, incoming: { ...nothing, watched_episodes: seen(episodes, season) }, trakt: "seen" });
  await fromTrakt([1, 2]);
  expect(await phone.db.rows("list_items")).toMatchObject([{ status: "watched", status_at: 2000 }]);
  await storeShow({ 1: [OUT, OUT], 2: [OUT, OUT] });
  await fromTrakt([1], 2);
  expect(await statuses()).toEqual(["watching"]);
});
