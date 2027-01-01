import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { openLibrary } from "../database/open-library";
import { refreshCatalogue } from "../progress/refresh-catalogue";
import { updateAlerts } from "./release-alerts";

const TASK = "cinq-release-dates";
const EVERY_SIX_HOURS = 6 * 60;

/**
 * Checks for new dates while the app is closed. Only titles that are due are asked for, so
 * most runs do nothing. Must run while the app's entry file loads.
 */
export function defineBackgroundRefresh() {
  TaskManager.defineTask(TASK, async () => {
    try {
      const db = await openLibrary();
      try {
        await refreshCatalogue(db);
      } finally {
        // Also when that failed: more days have come within reach.
        await updateAlerts(db);
      }
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      console.warn("[alerts] couldn't check for new dates", error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function setBackgroundRefresh(isOn: boolean) {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (isRegistered) {
    const options = await TaskManager.getTaskOptionsAsync<{ minimumInterval?: number }>(TASK);
    if (isOn && options?.minimumInterval === EVERY_SIX_HOURS) return;
    await BackgroundTask.unregisterTaskAsync(TASK);
  }
  if (isOn) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: EVERY_SIX_HOURS });
}
