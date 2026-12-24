import { alertsReady, useAlerts } from "@/store/alerts-store";
import { currentRegion, dataSourceReady } from "@/store/data-source-store";
import type { AppDatabase } from "../open-database";
import { areNotificationsAllowed, askForNotifications, phoneNotifier } from "./notifications";
import { cancelPlanned, planAlerts } from "./plan-alerts";

let last: Promise<void> = Promise.resolve();
let isFirstTime = true;

async function update(db: AppDatabase) {
  await Promise.all([alertsReady, dataSourceReady]);
  // Without permission nothing is planned, or it would count as shown.
  if (!useAlerts.getState().isOn || !(await areNotificationsAllowed())) {
    await cancelPlanned(db, phoneNotifier);
    isFirstTime = true;
    return;
  }
  await planAlerts({ db, notifier: phoneNotifier, region: currentRegion(), isFirstTime });
  isFirstTime = false;
}

/** Plans the alerts again after dates, lists or settings changed. One run at a time. */
export function updateAlerts(db: AppDatabase): Promise<void> {
  last = last.catch(() => undefined).then(() => update(db));
  return last;
}

/**
 * Asks for permission if needed. False: the phone's settings don't allow it. The wish is kept, so
 * alerts start as soon as they do.
 */
export async function turnOnAlerts(db: AppDatabase): Promise<boolean> {
  const isAllowed = await askForNotifications();
  useAlerts.getState().setIsOn(true);
  await updateAlerts(db);
  return isAllowed;
}

export async function turnOffAlerts(db: AppDatabase) {
  useAlerts.getState().setIsOn(false);
  await updateAlerts(db);
}
