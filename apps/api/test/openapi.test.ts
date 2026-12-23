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
        "/v1/discover/{type}",
        "/v1/trending/{type}",
        "/v1/search",
        "/v1/genres/{type}",
        "/v1/{type}/{id}",
        "/v1/{type}/{id}/recommendations",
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
