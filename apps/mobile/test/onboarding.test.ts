import { beforeEach, expect, it, vi } from "vite-plus/test";

const storage = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
  },
}));

beforeEach(() => {
  vi.resetModules();
  storage.clear();
});

const start = async () => {
  const store = await import("@/store/onboarding-store");
  await vi.waitFor(() => expect(store.useOnboarding.getState().ready).toBe(true));
  return store;
};

const fresh = { isDone: false, step: "welcome", hasAccess: false, hasTitles: false } as const;

it("introduces Cinq to somebody new only", async () => {
  const { needsOnboarding } = await start();
  expect(needsOnboarding(fresh)).toBe(true);
  expect(needsOnboarding({ ...fresh, hasAccess: true })).toBe(false);
  expect(needsOnboarding({ ...fresh, hasTitles: true })).toBe(false);
  expect(needsOnboarding({ ...fresh, isDone: true })).toBe(false);
});

it("goes on after a key was saved or lists were imported halfway", async () => {
  const { needsOnboarding } = await start();
  expect(needsOnboarding({ ...fresh, step: "tmdb", hasAccess: true })).toBe(true);
  expect(needsOnboarding({ ...fresh, step: "trakt", hasAccess: true, hasTitles: true })).toBe(true);
});

it("remembers the step when Android closes the app, and that it was finished", async () => {
  const first = await start();
  first.useOnboarding.getState().goTo("tmdb");
  vi.resetModules();
  const second = await start();
  expect(second.useOnboarding.getState()).toMatchObject({ step: "tmdb", isDone: false });
  second.useOnboarding.getState().finish();
  vi.resetModules();
  expect((await start()).useOnboarding.getState().isDone).toBe(true);
});

it("doesn't promise sharing yet", async () => {
  const { ONBOARDING_STEPS } = await start();
  expect(ONBOARDING_STEPS).not.toContain("sharing");
});
