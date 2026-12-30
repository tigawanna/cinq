import { app } from "@cinq/db/jazz";
import type { AccentId } from "@/hooks/theme/brand";
import { ownSettingsReady, useOwnSettings } from "@/store/own-settings-store";
import type { LibraryDb } from "../jazz";
import type { Reader, RowsOf } from "../library";
import { write } from "../watchlist-rows";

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

type SettingsRows = RowsOf<typeof app.settings>;

/** Two phones that were apart can both have made the row. The one changed last counts. */
const newestFor = (rows: SettingsRows, phone: string | null) =>
  rows
    .filter((row) => row.phone === phone)
    .reduce<SettingsRows[number] | undefined>((a, b) => (a && a.changed_at >= b.changed_at ? a : b), undefined);

/** The settings of this phone: its own if it has them, else the ones for all phones. */
export function toSettings(rows: SettingsRows, phone: string | null): Settings {
  const row = newestFor(rows, phone) ?? newestFor(rows, null);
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
  return toSettings(await reader.all(app.settings), useOwnSettings.getState().phone);
}

async function save(db: LibraryDb, phone: string | null, change: Partial<Settings>) {
  await write(db, async (tx) => {
    const rows = await tx.all(app.settings);
    const { dynamicColor: dynamic_color, shareText: share_text, ...rest } = { ...toSettings(rows, phone), ...change };
    const values = { ...rest, dynamic_color, share_text, changed_at: new Date() };
    const row = newestFor(rows, phone);
    if (row) tx.update(app.settings, row.id, values);
    else tx.insert(app.settings, { phone, ...values });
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
  await write(db, async (tx) => {
    for (const row of await tx.all(app.settings.where({ phone }))) tx.delete(app.settings, row.id);
  });
}

/** The country in the phone's language setting, such as KE in "en-KE". */
export function phoneRegion(locale = Intl.DateTimeFormat().resolvedOptions().locale): string {
  return /[-_]([A-Z]{2})(?=$|[-_])/.exec(locale)?.[1] ?? "US";
}

/** Whose release dates to use, outside React. */
export const readRegion = async ({ db }: LibraryDb) => (await readSettings(db)).region ?? phoneRegion();
