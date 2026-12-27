import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { calledUrl, FAKE_KEY, makeEnv, mockTmdb, request } from "./helpers";

const movie = { id: 1, title: "A", release_date: "2026-12-20" };
const tv = { id: 2, name: "B", first_air_date: "2026-12-19" };
const paged = (results: unknown[]) => ({ page: 1, results, total_pages: 3, total_results: 50 });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T23:30:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("GET /v1/health", () => {
  it("reports configuration without calling TMDB", async () => {
    const fetchMock = mockTmdb();
    const res = await request("/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: "cinq-api", tmdbConfigured: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports tmdbConfigured=false when the key is missing", async () => {
    const res = await request("/v1/health", { env: makeEnv({ TMDB_API_KEY: undefined }) });
    expect(await res.json()).toMatchObject({ tmdbConfigured: false });
  });
});

describe("GET /v1/tmdb/discover/:type", () => {
  it("movie: newest released first, up to today UTC", async () => {
    const fetchMock = mockTmdb(paged([movie]));
    const res = await request("/v1/tmdb/discover/movie");
    expect(res.status).toBe(200);
    const url = calledUrl(fetchMock);
    expect(url.origin + url.pathname).toBe("https://api.themoviedb.org/3/discover/movie");
    const p = Object.fromEntries(url.searchParams);
    expect(p).toEqual({
      page: "1",
      sort_by: "primary_release_date.desc",
      "primary_release_date.lte": "2026-12-22",
      "vote_count.gte": "10",
      include_adult: "false",
      include_video: "false",
      api_key: FAKE_KEY,
    });
    const body = await res.json();
    expect(body).toEqual({ ...paged([{ ...movie, media_type: "movie" }]) });
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=300");
  });

  it("tv: first_air_date desc, up to today", async () => {
    const fetchMock = mockTmdb(paged([tv]));
    const res = await request("/v1/tmdb/discover/tv?page=2&language=en-US&region=ke");
    const p = Object.fromEntries(calledUrl(fetchMock).searchParams);
    expect(calledUrl(fetchMock).pathname).toBe("/3/discover/tv");
    expect(p).toMatchObject({
      page: "2",
      language: "en-US",
      region: "KE",
      sort_by: "first_air_date.desc",
      "first_air_date.lte": "2026-12-22",
      "vote_count.gte": "10",
      include_adult: "false",
    });
    expect(p).not.toHaveProperty("primary_release_date.lte");
    expect(p).not.toHaveProperty("include_video");
    const body = (await res.json()) as { results: Array<{ media_type: string }> };
    expect(body.results[0]?.media_type).toBe("tv");
  });

  it("passes through whitelisted filters", async () => {
    const fetchMock = mockTmdb(paged([]));
    await request(
      "/v1/tmdb/discover/movie?with_genres=28,12&with_original_language=en&sort_by=revenue.desc&vote_count.gte=100&evil=1",
    );
    const p = Object.fromEntries(calledUrl(fetchMock).searchParams);
    expect(p).toMatchObject({
      with_genres: "28,12",
      with_original_language: "en",
      sort_by: "revenue.desc",
      "vote_count.gte": "100",
    });
    expect(p).not.toHaveProperty("evil");
  });

  it.each([
    ["/v1/tmdb/discover/anime"],
    ["/v1/tmdb/discover/tv?sort_by=revenue.desc"],
    ["/v1/tmdb/discover/movie?sort_by=title.asc"],
    ["/v1/tmdb/discover/movie?with_genres=abc"],
    ["/v1/tmdb/discover/movie?vote_count.gte=-1"],
    ["/v1/tmdb/discover/movie?language=english!"],
    ["/v1/tmdb/discover/movie?region=KEN"],
  ])("400 for %s", async (path) => {
    const fetchMock = mockTmdb();
    const res = await request(path);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "bad_request" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["0", "1"],
    ["-3", "1"],
    ["abc", "1"],
    ["9999", "500"],
    ["42", "42"],
  ])("clamps page=%s to %s", async (input, expected) => {
    const fetchMock = mockTmdb(paged([]));
    await request(`/v1/tmdb/discover/movie?page=${input}`);
    expect(calledUrl(fetchMock).searchParams.get("page")).toBe(expected);
  });
});

describe("GET /v1/tmdb/trending/:type", () => {
  it("defaults to week and tags media_type", async () => {
    const fetchMock = mockTmdb(paged([movie]));
    const res = await request("/v1/tmdb/trending/movie");
    expect(calledUrl(fetchMock).pathname).toBe("/3/trending/movie/week");
    const body = (await res.json()) as { results: Array<{ media_type: string }> };
    expect(body.results[0]?.media_type).toBe("movie");
  });

  it("supports window=day", async () => {
    const fetchMock = mockTmdb(paged([]));
    await request("/v1/tmdb/trending/tv?window=day");
    expect(calledUrl(fetchMock).pathname).toBe("/3/trending/tv/day");
  });

  it("400 on bad window", async () => {
    mockTmdb();
    expect((await request("/v1/tmdb/trending/tv?window=month")).status).toBe(400);
  });
});

describe("GET /v1/tmdb/search", () => {
  it("multi drops person results", async () => {
    const fetchMock = mockTmdb(
      paged([
        { ...movie, media_type: "movie" },
        { id: 9, name: "Someone", media_type: "person" },
        { ...tv, media_type: "tv" },
      ]),
    );
    const res = await request("/v1/tmdb/search?query=%20dune%20");
    const url = calledUrl(fetchMock);
    expect(url.pathname).toBe("/3/search/multi");
    expect(url.searchParams.get("query")).toBe("dune");
    expect(url.searchParams.get("include_adult")).toBe("false");
    const body = (await res.json()) as { results: Array<{ media_type: string }> };
    expect(body.results.map((r) => r.media_type)).toEqual(["movie", "tv"]);
  });

  it("type=tv searches tv and tags results", async () => {
    const fetchMock = mockTmdb(paged([tv]));
    const res = await request("/v1/tmdb/search?query=x&type=tv");
    expect(calledUrl(fetchMock).pathname).toBe("/3/search/tv");
    const body = (await res.json()) as { results: Array<{ media_type: string }> };
    expect(body.results[0]?.media_type).toBe("tv");
  });

  it.each([
    ["/v1/tmdb/search"],
    ["/v1/tmdb/search?query=%20%20"],
    ["/v1/tmdb/search?query=x&type=person"],
  ])("400 for %s", async (path) => {
    mockTmdb();
    const res = await request(path);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "bad_request" } });
  });
});

describe("details, recommendations, genres", () => {
  it("details append videos, credits, external ids and, for movies, release dates", async () => {
    const fetchMock = mockTmdb({ id: 550, title: "Fight Club" });
    const res = await request("/v1/tmdb/movie/550?language=en-US");
    const url = calledUrl(fetchMock);
    expect(url.pathname).toBe("/3/movie/550");
    expect(url.searchParams.get("append_to_response")).toBe(
      "videos,credits,external_ids,release_dates",
    );
    expect(url.searchParams.get("language")).toBe("en-US");
    expect(await res.json()).toEqual({ id: 550, title: "Fight Club", media_type: "movie" });
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=3600");
  });

  it("tv details", async () => {
    const fetchMock = mockTmdb({ id: 1399, name: "GoT" });
    await request("/v1/tmdb/tv/1399");
    expect(calledUrl(fetchMock).pathname).toBe("/3/tv/1399");
  });

  it.each([
    ["/v1/tmdb/movie/abc"],
    ["/v1/tmdb/tv/12.5"],
    ["/v1/tmdb/movie/0"],
    ["/v1/tmdb/movie/abc/recommendations"],
  ])("400 for non-numeric id %s", async (path) => {
    const fetchMock = mockTmdb();
    expect((await request(path)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("unknown type in details path is 404", async () => {
    mockTmdb();
    const res = await request("/v1/tmdb/person/1");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("recommendations are tagged", async () => {
    const fetchMock = mockTmdb(paged([tv]));
    const res = await request("/v1/tmdb/tv/1399/recommendations?page=3");
    const url = calledUrl(fetchMock);
    expect(url.pathname).toBe("/3/tv/1399/recommendations");
    expect(url.searchParams.get("page")).toBe("3");
    const body = (await res.json()) as { results: Array<{ media_type: string }> };
    expect(body.results[0]?.media_type).toBe("tv");
  });

  it("genres", async () => {
    const fetchMock = mockTmdb({ genres: [{ id: 28, name: "Action" }] });
    const res = await request("/v1/tmdb/genres/movie");
    expect(calledUrl(fetchMock).pathname).toBe("/3/genre/movie/list");
    expect(calledUrl(fetchMock).searchParams.has("page")).toBe(false);
    expect(await res.json()).toEqual({ genres: [{ id: 28, name: "Action" }] });
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=3600");
  });
});

describe("TMDB key handling and errors", () => {
  it("v4 token is sent as Bearer header, not in the URL", async () => {
    const v4 = "eyJhbGciOiJIUzI1NiJ9.fake.v4token";
    const fetchMock = mockTmdb(paged([]));
    await request("/v1/tmdb/discover/movie", { env: makeEnv({ TMDB_API_KEY: v4 }) });
    const url = calledUrl(fetchMock);
    expect(url.searchParams.has("api_key")).toBe(false);
    const init = fetchMock.mock.calls[0]?.[1] as { headers: Record<string, string> };
    expect(init.headers.authorization).toBe(`Bearer ${v4}`);
  });

  it("missing key gives 503", async () => {
    const fetchMock = mockTmdb();
    const res = await request("/v1/tmdb/discover/movie", { env: makeEnv({ TMDB_API_KEY: "  " }) });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: "tmdb_not_configured" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([500, 401, 429])("TMDB %s gives 502", async (status) => {
    mockTmdb({ status_message: `Invalid API key: ${FAKE_KEY}` }, status);
    const res = await request("/v1/tmdb/discover/tv");
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ error: { code: "upstream_error" } });
    expect(text).not.toContain(FAKE_KEY);
  });

  it("TMDB 404 gives 404", async () => {
    mockTmdb({ status_message: "not found" }, 404);
    const res = await request("/v1/tmdb/movie/999999999");
    expect(res.status).toBe(404);
  });

  it("network failure gives 502 without leaking the URL", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : input.toString();
        throw new TypeError(`fetch failed for ${url}`);
      }),
    );
    const res = await request("/v1/tmdb/discover/movie");
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(FAKE_KEY);
  });

  it("the key never appears in any response body or header", async () => {
    const paths = [
      "/v1/health",
      "/v1/tmdb/discover/movie",
      "/v1/tmdb/discover/tv",
      "/v1/tmdb/trending/movie",
      "/v1/tmdb/search?query=x",
      "/v1/tmdb/movie/1",
      "/v1/tmdb/tv/1/recommendations",
      "/v1/tmdb/genres/tv",
      "/v1/nope",
      "/v1/tmdb/discover/bad",
    ];
    for (const path of paths) {
      mockTmdb(paged([movie]));
      const res = await request(path);
      const text = await res.text();
      expect(text.includes(FAKE_KEY), path).toBe(false);
      expect([...res.headers.values()].join(" ").includes(FAKE_KEY), path).toBe(false);
    }
  });

  it("unknown route is a JSON 404", async () => {
    const res = await request("/v1/nope/nope/nope/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found", message: "Route not found" } });
  });
});

describe("CORS", () => {
  it("allows configured origins and exposes Retry-After", async () => {
    mockTmdb(paged([]));
    const res = await request("/v1/tmdb/discover/movie", {
      headers: { Origin: "http://localhost:3074" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:3074");
    expect(res.headers.get("access-control-expose-headers")).toContain("Retry-After");
  });

  it("does not echo unknown origins", async () => {
    mockTmdb(paged([]));
    const res = await request("/v1/tmdb/discover/movie", {
      headers: { Origin: "https://evil.example" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("preflight allows Authorization", async () => {
    const { default: app } = await import("../src/index");
    const res = await app.request(
      "/v1/tmdb/discover/movie",
      {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:3072",
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": "authorization",
        },
      },
      makeEnv(),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-headers")?.toLowerCase()).toContain(
      "authorization",
    );
  });
});

describe("people", () => {
  it("searches them by name and sends what they acted in", async () => {
    let fetchMock = mockTmdb(paged([{ id: 5, name: "Ann", known_for: [{ name: "Show" }] }]));
    const people = await request("/v1/tmdb/search/people?query=ann");
    expect(calledUrl(fetchMock).pathname).toBe("/3/search/person");
    expect((await people.json()) as unknown).toMatchObject({
      results: [{ id: 5, name: "Ann", profile_path: null, known_for: ["Show"] }],
    });
    fetchMock = mockTmdb({ cast: [{ ...movie, media_type: "movie", character: "Kim" }] });
    const films = await request("/v1/tmdb/people/5/filmography");
    expect(calledUrl(fetchMock).pathname).toBe("/3/person/5/combined_credits");
    expect(((await films.json()) as { results: unknown[] }).results).toHaveLength(1);
  });

  it("rejects an empty name and a bad id", async () => {
    const fetchMock = mockTmdb();
    expect((await request("/v1/tmdb/search/people?query=")).status).toBe(400);
    expect((await request("/v1/tmdb/people/0/filmography")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /v1/tmdb/tv/:id/episodes", () => {
  it("sends the episodes of the asked seasons, without the cast", async () => {
    const episode = {
      episode_number: 1,
      name: "Pilot",
      air_date: "2027-01-09",
      runtime: 45,
      crew: [],
    };
    const fetchMock = mockTmdb({ id: 7, "season/2": { episodes: [episode] } });
    const res = await request("/v1/tmdb/tv/7/episodes?seasons=2,2");
    expect(calledUrl(fetchMock).searchParams.get("append_to_response")).toBe("season/2");
    const { crew: _crew, ...kept } = episode;
    expect(await res.json()).toEqual({
      id: 7,
      seasons: [{ season_number: 2, episodes: [{ season_number: 2, ...kept }] }],
    });
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=3600");
  });

  it("needs seasons, at most 20, and only knows shows", async () => {
    const fetchMock = mockTmdb();
    const tooMany = Array.from({ length: 21 }, (_, index) => index).join(",");
    for (const query of ["", "?seasons=one", `?seasons=${tooMany}`]) {
      expect((await request(`/v1/tmdb/tv/7/episodes${query}`)).status).toBe(400);
    }
    expect((await request("/v1/tmdb/movie/7/episodes?seasons=1")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("upcoming titles", () => {
  it("passes a future range on and drops the vote minimum", async () => {
    const fetchMock = mockTmdb(paged([movie]));
    await request("/v1/tmdb/discover/movie?released_from=2027-01-01&released_until=2027-12-31");
    expect(Object.fromEntries(calledUrl(fetchMock).searchParams)).toMatchObject({
      "primary_release_date.gte": "2027-01-01",
      "primary_release_date.lte": "2027-12-31",
      "vote_count.gte": "0",
    });
    expect((await request("/v1/tmdb/discover/tv?released_from=soon")).status).toBe(400);
  });

  it("asks for movies on digital only when told to", async () => {
    const fetchMock = mockTmdb(paged([movie]));
    await request("/v1/tmdb/discover/movie?on_digital=true");
    expect(calledUrl(fetchMock).searchParams.get("with_release_type")).toBe("4");
    fetchMock.mockClear();
    await request("/v1/tmdb/discover/movie?on_digital=false");
    expect(calledUrl(fetchMock).searchParams.get("with_release_type")).toBeNull();
    expect((await request("/v1/tmdb/discover/movie?on_digital=maybe")).status).toBe(400);
  });
});
