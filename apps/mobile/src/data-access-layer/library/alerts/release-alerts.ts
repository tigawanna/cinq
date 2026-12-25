import AsyncStorage from "@react-native-async-storage/async-storage";
import { alertsReady, useAlerts } from "@/store/alerts-store";
import { currentRegion, dataSourceReady } from "@/store/data-source-store";
import type { LibraryDb } from "../jazz";
import { readLibrary } from "../library";
import { areNotificationsAllowed, askForNotifications, phoneNotifier } from "./notifications";
import { cancelPlanned, planAlerts, type PlannedAlerts } from "./plan-alerts";

let last: Promise<void> = Promise.resolve();
let isFirstTime = true;

/** Not in Jazz, which will sync: every phone plans its own alerts. */
const STORAGE_KEY = "cinq-planned-alerts";

async function update(db: LibraryDb) {
  await Promise.all([alertsReady, dataSourceReady]);
  const planned = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? "{}") as PlannedAlerts;
  try {
    // Without permission nothing is planned, or it would count as shown.
    if (!useAlerts.getState().isOn || !(await areNotificationsAllowed())) {
      await cancelPlanned(planned, phoneNotifier);
      isFirstTime = true;
      return;
    }
    const library = await readLibrary(db);
    await planAlerts(planned, { library, notifier: phoneNotifier, region: currentRegion(), isFirstTime });
    isFirstTime = false;
  } finally {
    // Also what was done before something failed.
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(planned));
  }
}

/** Plans the alerts again after dates, lists or settings changed. One run at a time. */
export function updateAlerts(db: LibraryDb): Promise<void> {
  last = last.catch(() => undefined).then(() => update(db));
  return last;
}

/**
 * Asks for permission if needed. False: the phone's settings don't allow it. The wish is kept, so
 * alerts start as soon as they do.
 */
export async function turnOnAlerts(db: LibraryDb): Promise<boolean> {
  const isAllowed = await askForNotifications();
  useAlerts.getState().setIsOn(true);
  await updateAlerts(db);
  return isAllowed;
}

export async function turnOffAlerts(db: LibraryDb) {
  useAlerts.getState().setIsOn(false);
  await updateAlerts(db);
}
