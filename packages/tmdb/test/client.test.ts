import { describe, expect, it, vi } from "vite-plus/test";
import {
  createTmdbClient,
  discoverParams,
  resolveReleases,
  TmdbError,
  type TmdbErrorCode,
} from "../src/index";

const KEY = "fakev3key0123456789abcdef0123456";
const page = (results: unknown[] = []) => ({ page: 1, results, total_pages: 1, total_results: 1 });

function setup(body: unknown = page(), init?: ResponseInit) {
  const fetch = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), init),
  );
  return { fetch, url: (n = 0) => new URL(fetch.mock.calls[n]![0]) };
}

async function codeOf(promise: Promise<unknown>): Promise<TmdbErrorCode> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TmdbError);
  return (error as TmdbError).code;
}

describe("key", () => {
  it("is read on every request when given as a function", async () => {
    const { fetch, url } = setup();
    let key: string | null = null;
    const tmdb = createTmdbClient({ apiKey: async () => key, fetch });
    expect(await codeOf(tmdb.trending("tv"))).toBe("missing_key");
    expect(fetch).not.toHaveBeenCalled();
    key = ` ${KEY} `;
    await tmdb.trending("tv");
    expect(url().searchParams.get("api_key")).toBe(KEY);
  });

  it("sends a v4 token as a header, never in the URL", async () => {
    const { fetch, url } = setup();
    await createTmdbClient({ apiKey: "eyJ.a.b", fetch }).verifyKey();
    expect(url().pathname).toBe("/3/authentication");
    expect(url().search).toBe("");
    expect(fetch.mock.calls[0]![1].headers).toMatchObject({ authorization: "Bearer eyJ.a.b" });
  });
});

describe("requests", () => {
  it("clamps pages and encodes the query", async () => {
    const { fetch, url } = setup();
    const tmdb = createTmdbClient({ apiKey: KEY, fetch });
    await tmdb.search({ query: " tom & jerry ", page: 9999 });
    expect(url().searchParams.get("query")).toBe("tom & jerry");
    expect(url().searchParams.get("page")).toBe("500");
  });

  it("rejects bad arguments without calling TMDB", async () => {
    const { fetch } = setup();
    const tmdb = createTmdbClient({ apiKey: KEY, fetch });
    expect(await codeOf(tmdb.search({ query: "  " }))).toBe("invalid_request");
    expect(await codeOf(tmdb.details("movie", 1.5))).toBe("invalid_request");
    // @ts-expect-error revenue is a movie-only sort
    expect(await codeOf(tmdb.discover("tv", { sort_by: "revenue.desc" }))).toBe("invalid_request");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("errors", () => {
  it.each([
    [401, "invalid_key"],
    [404, "not_found"],
    [429, "rate_limited"],
    [500, "upstream_error"],
  ])("maps %s to %s", async (status, code) => {
    const { fetch } = setup({}, { status });
    expect(await codeOf(createTmdbClient({ apiKey: KEY, fetch }).details("tv", 1))).toBe(code);
  });

  it("carries Retry-After, and leaves it out when absent", async () => {
    const limited = async (headers?: HeadersInit) => {
      const { fetch } = setup({}, { status: 429, headers });
      return createTmdbClient({ apiKey: KEY, fetch })
        .genres("tv")
        .catch((e: unknown) => (e as TmdbError).retryAfter);
    };
    expect(await limited({ "retry-after": "7" })).toBe(7);
    expect(await limited()).toBeUndefined();
  });

  it("never leaks the key from a failed fetch", async () => {
    const fetch = vi.fn(async (url: string) => {
      throw new TypeError(`failed: ${url}`);
    });
    const error = await createTmdbClient({ apiKey: KEY, fetch })
      .genres("movie")
      .catch((e: unknown) => e as TmdbError);
    expect(error).toMatchObject({ code: "network_error" });
    expect(JSON.stringify(error) + (error as TmdbError).message).not.toContain(KEY);
  });

  it("lets aborts through untouched", async () => {
    const controller = new AbortController();
    const abort = new DOMException("Aborted", "AbortError");
    const fetch = vi.fn(async () => {
      controller.abort();
      throw abort;
    });
    const tmdb = createTmdbClient({ apiKey: KEY, fetch });
    await expect(tmdb.genres("tv", {}, { signal: controller.signal })).rejects.toBe(abort);
  });
});

describe("discover dates", () => {
  const now = new Date("2026-12-24T12:00:00Z");

  it("stops at today by default, and wants some votes", () => {
    const params = discoverParams("movie", {}, now);
    expect(params["primary_release_date.lte"]).toBe("2026-12-24");
    expect(params["vote_count.gte"]).toBe(10);
  });

  it("looks ahead when asked, without needing votes", () => {
    const query = { released_from: "2027-01-01", released_until: "2027-12-31" };
    const movies = discoverParams("movie", query, now);
    expect(movies["primary_release_date.gte"]).toBe("2027-01-01");
    expect(movies["primary_release_date.lte"]).toBe("2027-12-31");
    expect(movies["vote_count.gte"]).toBe(0);
    const shows = discoverParams("tv", { released_from: "2026-12-25" }, now);
    expect(shows["first_air_date.gte"]).toBe("2026-12-25");
    expect(shows["first_air_date.lte"]).toBeUndefined();
  });

  it("finds movies that are on digital by now, and ignores that for shows", () => {
    const movies = discoverParams("movie", { on_digital: true }, now);
    expect(movies).toMatchObject({ with_release_type: 4, "release_date.lte": "2026-12-24" });
    expect(movies["primary_release_date.lte"]).toBe("2026-12-24");
    for (const params of [
      discoverParams("movie", {}, now),
      discoverParams("tv", { on_digital: true }, now),
    ]) {
      expect(params).not.toHaveProperty("with_release_type");
      expect(params).not.toHaveProperty("release_date.lte");
    }
  });

  it("finds movies that came to theatres lately, and ignores that for shows", () => {
    const query = { in_theatres: true, released_from: "2026-10-25", released_until: "2026-12-24" };
    expect(discoverParams("movie", query, now)).toMatchObject({
      with_release_type: "2|3",
      "release_date.gte": "2026-10-25",
      "release_date.lte": "2026-12-24",
      "primary_release_date.gte": "2026-10-25",
      "vote_count.gte": 10,
    });
    expect(discoverParams("tv", query, now)).not.toHaveProperty("with_release_type");
  });

  it("rejects dates that aren't dates", () => {
    expect(() => discoverParams("tv", { released_from: "next year" }, now)).toThrow(TmdbError);
  });
});

describe("episodes", () => {
  it("asks for several seasons at once and keeps only what we use", async () => {
    const episode = {
      episode_number: 1,
      name: "Pilot",
      air_date: "",
      runtime: 50,
      crew: [1],
      guest_stars: [2],
    };
    const { fetch, url } = setup({ id: 5, "season/1": { episodes: [episode] } });
    const result = await createTmdbClient({ apiKey: KEY, fetch }).episodes(5, { seasons: [1, 9] });
    expect(url().searchParams.get("append_to_response")).toBe("season/1,season/9");
    expect(result).toEqual({
      id: 5,
      seasons: [
        {
          season_number: 1,
          episodes: [
            { season_number: 1, episode_number: 1, name: "Pilot", air_date: null, runtime: 50 },
          ],
        },
      ],
    });
  });

  it("refuses more seasons than TMDB answers", async () => {
    const { fetch } = setup();
    const tmdb = createTmdbClient({ apiKey: KEY, fetch });
    const seasons = Array.from({ length: 21 }, (_, index) => index);
    expect(await codeOf(tmdb.episodes(5, { seasons }))).toBe("invalid_request");
    expect(await codeOf(tmdb.episodes(5, { seasons: [] }))).toBe("invalid_request");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("resolveReleases", () => {
  const country = (iso_3166_1: string, ...dates: [type: number, date: string][]) => ({
    iso_3166_1,
    release_dates: dates.map(([type, date]) => ({ type, release_date: `${date}T00:00:00.000Z` })),
  });
  const us = country(
    "US",
    [1, "2024-02-20"],
    [3, "2024-03-01"],
    [4, "2024-04-16"],
    [2, "2026-11-13"],
  );

  it("takes the first theatrical date, not the premiere or a re-release", () => {
    expect(resolveReleases([us], "US")).toEqual({
      theatrical: { date: "2024-03-01", country: "US" },
      digital: { date: "2024-04-16", country: "US" },
    });
  });

  it("prefers the viewer's country, and falls back per kind", () => {
    const germany = country("DE", [3, "2024-02-29"]);
    expect(resolveReleases([us, germany], "DE")).toEqual({
      theatrical: { date: "2024-02-29", country: "DE" },
      digital: { date: "2024-04-16", country: "US" },
    });
    expect(resolveReleases([us], "KE").theatrical).toEqual({ date: "2024-03-01", country: "US" });
  });

  it("ignores a US digital date from before the movie opens here", () => {
    const japan = country("JP", [3, "2024-06-01"]);
    expect(resolveReleases([us, japan], "JP").digital).toBeNull();
  });

  it("knows nothing when neither has a date", () => {
    expect(resolveReleases([country("KR", [3, "2024-01-01"])], "KE")).toEqual({
      theatrical: null,
      digital: null,
    });
  });
});

describe("filmography", () => {
  it("has each title once, without talk shows and archive footage", async () => {
    const cast = [
      { id: 1, media_type: "tv", name: "Soap", character: "Donna", credit_id: "a", order: 1 },
      { id: 1, media_type: "tv", name: "Soap", character: "Donna Brown" },
      { id: 1, media_type: "movie", title: "Same id", character: "Self" },
      { id: 2, media_type: "tv", name: "Talk show", character: "Self - Guest" },
      { id: 3, media_type: "movie", title: "Clips", character: "Self (archive footage)" },
      { id: 4, media_type: "tv", name: "Drama", character: "Selfridge" },
      { id: 5, media_type: "tv", name: "Announced" },
    ];
    const { fetch, url } = setup({ cast, crew: [{ id: 9, media_type: "movie" }] });
    const { results } = await createTmdbClient({ apiKey: KEY, fetch }).filmography(7);
    expect(url().pathname).toBe("/3/person/7/combined_credits");
    expect(results.map((title) => `${title.media_type}:${title.id}`)).toEqual([
      "tv:1",
      "movie:1",
      "tv:4",
      "tv:5",
    ]);
    expect(results[0]).toEqual({ id: 1, media_type: "tv", name: "Soap" });
  });
});
