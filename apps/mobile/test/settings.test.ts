import permissions from "@cinq/db/jazz/permissions" with { type: "json" };
import { app } from "@cinq/db/jazz";
import { startTestJazz } from "jazz-tools/testing";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { takeOldSettings } from "@/data-access-layer/library/settings/old-settings";
import {
  changeSettings,
  DEFAULT_SETTINGS,
  keepOwnSettings,
  phoneRegion,
  readRegion,
  readSettings,
  shareSettings,
} from "@/data-access-layer/library/settings/settings-rows";
import { useOwnSettings } from "@/store/own-settings-store";
import { openPhone, type Phone } from "./fake-jazz";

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
  useOwnSettings.setState({ phone: null });
  phone = await openPhone();
});
afterEach(() => phone.close());

const rows = () => phone.db.db.all(app.settings);

it("starts with the defaults, and stores nothing until something is changed", async () => {
  expect(await readSettings(phone.db.db)).toEqual(DEFAULT_SETTINGS);
  expect(await readRegion(phone.db)).toBe(phoneRegion());
  expect(await rows()).toEqual([]);
});

it("changes one thing and keeps the rest, in one row", async () => {
  await changeSettings({ db: phone.db, change: { accent: "teal", dynamicColor: false } });
  await changeSettings({ db: phone.db, change: { region: "KE" } });
  await changeSettings({ db: phone.db, change: { appearance: "dark" } });
  const expected = { appearance: "dark", accent: "teal", dynamicColor: false, region: "KE", shareText: null };
  expect(await readSettings(phone.db.db)).toEqual(expected);
  expect(await rows()).toHaveLength(1);
  await changeSettings({ db: phone.db, change: { region: null } });
  expect(await readSettings(phone.db.db)).toEqual({ ...expected, region: null });
});

it("keeps your own text for sharing, until you go back to Cinq's", async () => {
  await changeSettings({ db: phone.db, change: { shareText: "Watching {title}" } });
  await changeSettings({ db: phone.db, change: { accent: "teal" } });
  expect(await readSettings(phone.db.db)).toMatchObject({ shareText: "Watching {title}", accent: "teal" });
  await changeSettings({ db: phone.db, change: { shareText: null } });
  expect(await readSettings(phone.db.db)).toMatchObject({ shareText: null, accent: "teal" });
});

it("lets a phone have its own settings, and go back", async () => {
  await changeSettings({ db: phone.db, change: { accent: "teal", region: "KE" } });
  await keepOwnSettings({ db: phone.db, phone: "this-phone" });
  expect(await readSettings(phone.db.db)).toMatchObject({ accent: "teal", region: "KE" });
  await changeSettings({ db: phone.db, change: { accent: "blue" } });
  expect(await readSettings(phone.db.db)).toMatchObject({ accent: "blue", region: "KE" });
  // What another phone of the same account sees.
  useOwnSettings.setState({ phone: null });
  expect(await readSettings(phone.db.db)).toMatchObject({ accent: "teal" });
  useOwnSettings.setState({ phone: "this-phone" });
  await shareSettings({ db: phone.db });
  expect(await readSettings(phone.db.db)).toMatchObject({ accent: "teal" });
  expect(await rows()).toHaveLength(1);
});

it("takes the settings of an older version along, but not over newer ones", async () => {
  await takeOldSettings(phone.db);
  const old = { appearance: "system", accent: "lime", dynamicColor: false, region: "KE", shareText: null };
  expect(await readSettings(phone.db.db)).toEqual(old);
  expect(storage.has("theme-settings")).toBe(false);
  await changeSettings({ db: phone.db, change: { accent: "teal" } });
  await takeOldSettings(phone.db);
  expect(await readSettings(phone.db.db)).toMatchObject({ accent: "teal" });
});

it("brings the settings to your other phone, and the last change wins", async () => {
  const server = await startTestJazz({ app, permissions });
  const signedIn = { url: server.url, token: server.bearer("ann") };
  const [one, two] = [await openPhone(signedIn), await openPhone(signedIn)];
  try {
    await changeSettings({ db: one.db, change: { accent: "violet" } });
    await vi.waitFor(async () => expect(await readSettings(two.db.db)).toMatchObject({ accent: "violet" }), 10_000);
    await changeSettings({ db: two.db, change: { accent: "lime" } });
    await vi.waitFor(async () => expect(await readSettings(one.db.db)).toMatchObject({ accent: "lime" }), 10_000);
  } finally {
    await one.close();
    await two.close();
    await server.stop();
  }
});
