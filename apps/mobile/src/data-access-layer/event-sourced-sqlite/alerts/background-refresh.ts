import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { listsDb } from "../database";
import { refreshCatalogue } from "../progress/refresh-catalogue";
import { BACKGROUND_TASK_MINUTES } from "../shared-lists/sync-slots";
import { updateAlerts } from "./release-alerts";

const TASK = "cinq-release-dates";
const EVERY_SIX_HOURS = 6 * 60;

/**
 * Checks for new dates while the app is closed. Only titles that are due are asked for, so
 * most runs do nothing. Must run while the app's entry file loads, like the shared lists' task.
 */
export function defineBackgroundRefresh() {
  TaskManager.defineTask(TASK, async () => {
    try {
      const db = await listsDb.ensureDb();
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

/**
 * Android runs all background tasks of an app at one interval: that of the last one registered.
 * So while shared lists sync in the background, this one must ask for the same interval.
 */
export async function setBackgroundRefresh({ isOn, isSyncing }: { isOn: boolean; isSyncing: boolean }) {
  const minimumInterval = isSyncing ? BACKGROUND_TASK_MINUTES : EVERY_SIX_HOURS;
  const isRegistered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (isRegistered) {
    const options = await TaskManager.getTaskOptionsAsync<{ minimumInterval?: number }>(TASK);
    if (isOn && options?.minimumInterval === minimumInterval) return;
    await BackgroundTask.unregisterTaskAsync(TASK);
  }
  if (isOn) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval });
}
