import { app } from "@cinq/db/jazz";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LibraryDb } from "../jazz";
import { changeSettings, type Settings } from "./settings-rows";

/**
 * Settings were in AsyncStorage before they were in Jazz. This takes them along once, and can go
 * when nobody has a version from before 26 December 2026 any more.
 */
const THEME = "theme-settings";
// Read while the app loads: the store that had the country saves itself again without it.
const saved = Promise.all([AsyncStorage.getItem(THEME), AsyncStorage.getItem("data-source")]);

const stateOf = (text: string | null) => (text ? (JSON.parse(text) as { state?: Partial<Settings> }).state : undefined);

export async function takeOldSettings(db: LibraryDb) {
  const [theme, source] = await saved;
  if (theme === null) return;
  const { appearance, dynamicColor, accent } = stateOf(theme) ?? {};
  const old = { appearance, dynamicColor, accent, region: stateOf(source)?.region };
  const change = Object.fromEntries(Object.entries(old).filter(([, value]) => value !== undefined && value !== null));
  if ((await db.db.all(app.settings)).length === 0) await changeSettings({ db, change });
  await AsyncStorage.removeItem(THEME);
}
