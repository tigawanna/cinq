import { describe, expect, it, vi } from "vite-plus/test";
import { createTmdbClient, TmdbError, type TmdbErrorCode } from "../src/index";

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
