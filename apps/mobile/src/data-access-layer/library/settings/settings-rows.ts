import type { AccentId } from "@/hooks/theme/brand";
import { ownSettingsReady, useOwnSettings } from "@/store/own-settings-store";
import type { LibraryDb, Reader } from "../database/database";
import type { SettingsRow } from "../database/tables";

export type AppearanceMode = "system" | "light" | "dark";

export interface Settings {
  /** Light / dark, or follow the system. */
  appearance: AppearanceMode;
  /**
   * Use the wallpaper (Material You) palette where the device has one. When
   * on, it wins over `accent`; turning it off falls back to `accent`.
   */
  dynamicColor: boolean;
  /** Seed colour used when wallpaper colours are off or unavailable. `cinq` is the brand theme. */
  accent: AccentId;
  /** Whose release dates to show, e.g. "KE". Null: the country the phone is set to. */
  region: string | null;
  /** The text beside a shared picture, with places for the title and so on. Null: Cinq's own. */
  shareText: string | null;
}

export const DEFAULT_SETTINGS: Settings = { appearance: "system", dynamicColor: true, accent: "cinq", region: null, shareText: null };

/** The `phone` of the settings for all phones. */
const ALL_PHONES = "";

/** The settings of this phone: its own if it has them, else the ones for all phones. */
export function toSettings(rows: readonly SettingsRow[], phone: string | null): Settings {
  const row = rows.find((each) => each.phone === phone) ?? rows.find((each) => each.phone === ALL_PHONES);
  if (!row) return DEFAULT_SETTINGS;
  // An accent of a newer version falls back to the brand in `accentById`.
  return {
    appearance: row.appearance,
    dynamicColor: row.dynamic_color,
    accent: row.accent as AccentId,
    region: row.region,
    shareText: row.share_text,
  };
}

/** Outside React. Screens get them from `useSettings`. */
export async function readSettings(reader: Reader): Promise<Settings> {
  await ownSettingsReady;
  return toSettings(await reader.rows("settings"), useOwnSettings.getState().phone);
}

function save(db: LibraryDb, phone: string | null, change: Partial<Settings>) {
  return db.write(async (tx) => {
    const settings = { ...toSettings(await tx.rows("settings"), phone), ...change };
    const { dynamicColor: dynamic_color, shareText: share_text, ...rest } = settings;
    await tx.put("settings", [{ phone: phone ?? ALL_PHONES, ...rest, dynamic_color, share_text }]);
  });
}

export async function changeSettings({ db, change }: { db: LibraryDb; change: Partial<Settings> }) {
  await ownSettingsReady;
  await save(db, useOwnSettings.getState().phone, change);
}

/** Gives this phone its own settings, starting with the ones it has now. */
export async function keepOwnSettings({ db, phone }: { db: LibraryDb; phone: string }) {
  await save(db, phone, {});
  useOwnSettings.getState().setPhone(phone);
}

/** Goes back to the settings for all phones, and forgets this phone's own. */
export async function shareSettings({ db }: { db: LibraryDb }) {
  await ownSettingsReady;
  const { phone, setPhone } = useOwnSettings.getState();
  if (phone === null) return;
  setPhone(null);
  await db.write((tx) => tx.run("settings", "DELETE FROM settings WHERE phone = ?", [phone]));
}

/** The country in the phone's language setting, such as KE in "en-KE". */
export function phoneRegion(locale = Intl.DateTimeFormat().resolvedOptions().locale): string {
  return /[-_]([A-Z]{2})(?=$|[-_])/.exec(locale)?.[1] ?? "US";
}

/** Whose release dates to use, outside React. */
export const readRegion = async (db: Reader) => (await readSettings(db)).region ?? phoneRegion();
