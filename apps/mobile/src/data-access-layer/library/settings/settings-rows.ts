import type { AccentId } from "@/hooks/theme/brand";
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

/** There is one row. The column is from when a phone could have its own settings next to those of an account. */
const PHONE = "";

export function toSettings(rows: readonly SettingsRow[]): Settings {
  const row = rows.find((each) => each.phone === PHONE);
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
export const readSettings = async (reader: Reader): Promise<Settings> => toSettings(await reader.rows("settings"));

export const changeSettings = ({ db, change }: { db: LibraryDb; change: Partial<Settings> }) =>
  db.write(async (tx) => {
    const { dynamicColor: dynamic_color, shareText: share_text, ...rest } = { ...(await readSettings(tx)), ...change };
    await tx.put("settings", [{ phone: PHONE, ...rest, dynamic_color, share_text }]);
  });

/** The country in the phone's language setting, such as KE in "en-KE". */
export function phoneRegion(locale = Intl.DateTimeFormat().resolvedOptions().locale): string {
  return /[-_]([A-Z]{2})(?=$|[-_])/.exec(locale)?.[1] ?? "US";
}

/** Whose release dates to use, outside React. */
export const readRegion = async (db: Reader) => (await readSettings(db)).region ?? phoneRegion();
