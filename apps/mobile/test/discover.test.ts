import type { MediaResult } from "@cinq/tmdb";
import { describe, expect, it, vi } from "vite-plus/test";
import { actorTitles, DEFAULT_ACTOR_VIEW } from "@/components/discover/actor-titles";
import { DEFAULT_FEEDS, migrateDiscover, useDiscoverStore } from "@/store/discover-store";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));

const title = (id: number, media_type: "movie" | "tv", date: string, votes: number, rating: number) =>
  ({
    id,
    media_type,
    [media_type === "movie" ? "release_date" : "first_air_date"]: date,
    vote_count: votes,
    vote_average: rating,
  }) as unknown as MediaResult;

describe("an actor's titles", () => {
  const titles = [
    title(1, "movie", "2023-07-19", 9000, 7),
    title(2, "tv", "1985-03-18", 64, 8),
    title(3, "movie", "", 0, 0),
    title(4, "movie", "2027-06-01", 0, 0),
    title(5, "tv", "2020-01-01", 3, 10),
  ];
  const ids = (view: Partial<typeof DEFAULT_ACTOR_VIEW>) =>
    actorTitles(titles, { ...DEFAULT_ACTOR_VIEW, ...view }).map((item) => item.id);

  it("mixes movies and shows, best known first", () => {
    expect(ids({})).toEqual([1, 2, 5, 3, 4]);
    expect(ids({ show: "tv" })).toEqual([2, 5]);
    expect(titles[0]?.id).toBe(1);
  });

  it("puts undated titles last, and barely rated ones below real ratings", () => {
    expect(ids({ sort: "newest" })).toEqual([4, 1, 5, 2, 3]);
    expect(ids({ sort: "rating" })).toEqual([2, 1, 5, 3, 4]);
  });
});

describe("the Discover store", () => {
  it("empties the search box and starts with fresh filters when you pick an actor", () => {
    const store = useDiscoverStore.getState();
    store.setQuery("margot");
    store.setActorView({ show: "tv" });
    store.setActor({ id: 1, name: "Margot Robbie", profile_path: null, known_for: [] });
    expect(useDiscoverStore.getState()).toMatchObject({
      query: "",
      queryClears: store.queryClears + 1,
      actorView: DEFAULT_ACTOR_VIEW,
    });
  });

  it("knows which way the tabs moved", () => {
    const { setTab } = useDiscoverStore.getState();
    setTab("person");
    expect(useDiscoverStore.getState().movedRight).toBe(true);
    setTab("tv");
    expect(useDiscoverStore.getState().movedRight).toBe(false);
  });

  it("keeps the tab and filters of an earlier version", () => {
    const feeds = { ...DEFAULT_FEEDS, tv: { ...DEFAULT_FEEDS.tv, with_genres: "18" } };
    expect(migrateDiscover({ mediaType: "tv", feeds }, 2)).toEqual({ tab: "tv", feeds });
    expect(migrateDiscover({ mediaType: "tv", feeds }, 1)).toEqual({ tab: "tv", feeds: DEFAULT_FEEDS });
    expect(migrateDiscover(undefined, 0)).toEqual({ tab: "movie", feeds: DEFAULT_FEEDS });
  });
});
