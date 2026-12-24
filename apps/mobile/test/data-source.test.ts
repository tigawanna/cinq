import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const saved = JSON.stringify({ state: { source: "server", region: "KE" }, version: 0 });
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => saved, setItem: async () => undefined },
}));
vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null }));
vi.mock("@/data-access-layer/auth/auth-api", () => ({ getAuthToken: async () => null }));

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

async function start(apiUrl: string | undefined) {
  vi.stubEnv("EXPO_PUBLIC_API_URL", apiUrl);
  const { dataSourceReady, useDataSource } = await import("@/store/data-source-store");
  await dataSourceReady;
  return useDataSource.getState();
}

it("keeps the server you chose while the build knows one", async () => {
  expect(await start("https://api.example.com")).toMatchObject({ source: "server", region: "KE" });
});

it("goes back to TMDB in a build without a server, and keeps the rest", async () => {
  expect(await start(undefined)).toMatchObject({ source: "device", region: "KE" });
  expect(await start("")).toMatchObject({ source: "device" });
});

it("never sends a request without a server", async () => {
  vi.stubEnv("EXPO_PUBLIC_API_URL", undefined);
  const fetch = vi.spyOn(globalThis, "fetch");
  const { apiGet } = await import("@/data-access-layer/api/client");
  await expect(apiGet("/v1/tmdb/search")).rejects.toMatchObject({ code: "no_server" });
  expect(fetch).not.toHaveBeenCalled();
});
