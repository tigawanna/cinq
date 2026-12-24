import { syncIfDue } from "event-sourced-sqlite";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getCurrentUser } from "@/lib/react-native-firebase/auth";
import { acquireSharedLists, type SyncSession } from "./database";
import { BACKGROUND_SLOTS, BACKGROUND_TASK_MINUTES, BACKGROUND_WINDOW_MS } from "./sync-slots";

const TASK = "cinq-shared-lists-sync";

/** One background run for this account. Resolves to `null` when there is nothing to do yet. */
export async function syncInBackground(session: SyncSession) {
  const { lists, release } = await acquireSharedLists(session);
  try {
    return await syncIfDue(lists.events, BACKGROUND_SLOTS, { windowMs: BACKGROUND_WINDOW_MS });
  } finally {
    await release();
  }
}

/** Must run while the app's entry file loads: the system may start the app only for this. */
export function defineBackgroundSync() {
  TaskManager.defineTask(TASK, async () => {
    try {
      const user = getCurrentUser();
      if (user) {
        const result = await syncInBackground({ uid: user.uid });
        if (result?.pushError) throw result.pushError;
      }
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      // Edits stay queued on the phone. The next run, or opening the app, tries again.
      console.warn("[sync] background sync failed", error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/** On while someone is signed in. */
export async function setBackgroundSync(isOn: boolean) {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (isOn && !isRegistered) {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: BACKGROUND_TASK_MINUTES });
  } else if (!isOn && isRegistered) {
    await BackgroundTask.unregisterTaskAsync(TASK);
  }
}
