import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

let saved: string | null;
const save = (source: string, version: number) => JSON.stringify({ state: { source }, version });
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => saved, setItem: async () => undefined },
}));
vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null }));
vi.mock("@/data-access-layer/auth/auth-api", () => ({ getAuthToken: async () => null }));

beforeEach(() => {
  vi.resetModules();
  saved = null;
});
afterEach(() => vi.unstubAllEnvs());

async function start(apiUrl: string | undefined) {
  vi.stubEnv("EXPO_PUBLIC_API_URL", apiUrl);
  const { dataSourceReady, useDataSource } = await import("@/store/data-source-store");
  await dataSourceReady;
  return useDataSource.getState();
}

it("uses the server when the build knows one", async () => {
  expect(await start("https://api.example.com")).toMatchObject({ source: "server" });
});

it("moves phones of before the server to it, but keeps a later choice for your own key", async () => {
  saved = save("device", 0);
  expect(await start("https://api.example.com")).toMatchObject({ source: "server" });
  vi.resetModules();
  saved = save("device", 1);
  expect(await start("https://api.example.com")).toMatchObject({ source: "device" });
});

it("offers accounts only when the server has them", async () => {
  vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.com");
  expect((await import("@/lib/env/client-env")).hasAccounts).toBe(false);
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_ACCOUNTS", "1");
  expect((await import("@/lib/env/client-env")).hasAccounts).toBe(true);
});

it("goes back to TMDB in a build without a server", async () => {
  saved = save("server", 1);
  expect(await start(undefined)).toMatchObject({ source: "device" });
  vi.resetModules();
  expect(await start("")).toMatchObject({ source: "device" });
});

it("never sends a request without a server", async () => {
  vi.stubEnv("EXPO_PUBLIC_API_URL", undefined);
  const fetch = vi.spyOn(globalThis, "fetch");
  const { apiGet } = await import("@/data-access-layer/api/client");
  await expect(apiGet("/v1/tmdb/search")).rejects.toMatchObject({ code: "no_server" });
  expect(fetch).not.toHaveBeenCalled();
});
