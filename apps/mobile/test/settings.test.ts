import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { takeOldSettings } from "@/data-access-layer/library/settings/old-settings";
import {
  changeSettings,
  DEFAULT_SETTINGS,
  phoneRegion,
  readRegion,
  readSettings,
} from "@/data-access-layer/library/settings/settings-rows";
import { openPhone, type Phone } from "./fake-sqlite";

const storage = vi.hoisted(
  () =>
    new Map([
      ["theme-settings", JSON.stringify({ state: { appearance: "system", dynamicColor: false, accent: "lime" } })],
      ["data-source", JSON.stringify({ state: { source: "device", region: "KE" } })],
    ]),
);
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async () => undefined,
    removeItem: async (key: string) => void storage.delete(key),
  },
}));

let phone: Phone;
beforeEach(async () => {
  phone = await openPhone();
});
afterEach(() => phone.close());

const rows = () => phone.db.rows("settings");

it("starts with the defaults, and stores nothing until something is changed", async () => {
  expect(await readSettings(phone.db)).toEqual(DEFAULT_SETTINGS);
  expect(await readRegion(phone.db)).toBe(phoneRegion());
  expect(await rows()).toEqual([]);
});

it("changes one thing and keeps the rest, in one row", async () => {
  await changeSettings({ db: phone.db, change: { accent: "teal", dynamicColor: false } });
  await changeSettings({ db: phone.db, change: { region: "KE" } });
  await changeSettings({ db: phone.db, change: { appearance: "dark" } });
  const expected = { appearance: "dark", accent: "teal", dynamicColor: false, region: "KE", shareText: null };
  expect(await readSettings(phone.db)).toEqual(expected);
  expect(await rows()).toHaveLength(1);
  await changeSettings({ db: phone.db, change: { region: null } });
  expect(await readSettings(phone.db)).toEqual({ ...expected, region: null });
});

it("keeps your own text for sharing, until you go back to Cinq's", async () => {
  await changeSettings({ db: phone.db, change: { shareText: "Watching {title}" } });
  await changeSettings({ db: phone.db, change: { accent: "teal" } });
  expect(await readSettings(phone.db)).toMatchObject({ shareText: "Watching {title}", accent: "teal" });
  await changeSettings({ db: phone.db, change: { shareText: null } });
  expect(await readSettings(phone.db)).toMatchObject({ shareText: null, accent: "teal" });
});

it("takes the settings of an older version along, but not over newer ones", async () => {
  await takeOldSettings(phone.db);
  const old = { appearance: "system", accent: "lime", dynamicColor: false, region: "KE", shareText: null };
  expect(await readSettings(phone.db)).toEqual(old);
  expect(storage.has("theme-settings")).toBe(false);
  await changeSettings({ db: phone.db, change: { accent: "teal" } });
  await takeOldSettings(phone.db);
  expect(await readSettings(phone.db)).toMatchObject({ accent: "teal" });
});
