import { describe, expect, it } from "vite-plus/test";
import { request } from "./helpers";

describe("OpenAPI", () => {
  it("serves the spec without auth, with the documented routes", async () => {
    const res = await request("/openapi.json", {
      headers: { Authorization: "Bearer not-a-token" },
    });
    expect(res.status).toBe(200);
    const spec = (await res.json()) as { paths: Record<string, unknown> };
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        "/v1/health",
        "/v1/tmdb/discover/{type}",
        "/v1/tmdb/trending/{type}",
        "/v1/tmdb/search",
        "/v1/tmdb/search/people",
        "/v1/tmdb/people/{id}/filmography",
        "/v1/tmdb/genres/{type}",
        "/v1/tmdb/{type}/{id}",
        "/v1/tmdb/{type}/{id}/recommendations",
        "/v1/tmdb/{type}/{id}/episodes",
        "/v1/sync",
        "/v1/lists/{listId}",
        "/v1/lists/{listId}/invites",
        "/v1/lists/{listId}/members/{uid}",
        "/v1/invites/{code}",
        "/v1/invites/{code}/join",
      ]),
    );
    expect(spec.paths).not.toHaveProperty("/openapi.json");
  });

  it("serves the docs page", async () => {
    const res = await request("/docs");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
  });
});
