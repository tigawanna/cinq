import { sql } from "drizzle-orm";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { syncInBackground } from "@/data-access-layer/event-sourced-sqlite/shared-lists/background-task";
import { acquireSharedLists } from "@/data-access-layer/event-sourced-sqlite/shared-lists/database";
import { createSharedList } from "@/data-access-layer/event-sourced-sqlite/shared-lists/rows";
import { BACKGROUND_TASK_MINUTES } from "@/data-access-layer/event-sourced-sqlite/shared-lists/sync-slots";
import { createCheckApi, reportToServer } from "./check-api";
import type { Log } from "./checks";

const TASK = "cinq-sync-check";
const UID = "check-background";

/** Runs the app's own background sync as the check account. Not in store builds. */
export function defineBackgroundCheck() {
  TaskManager.defineTask(TASK, async () => {
    const startedAt = Date.now();
    try {
      const result = await syncInBackground({ uid: UID, api: await createCheckApi(UID) });
      await reportToServer("background task", { result: result ?? "not due", ms: Date.now() - startedAt });
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      await reportToServer("background task", { error: String(error) });
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/** Leaves an edit that only the background task will send. */
export async function scheduleBackgroundCheck(log: Log) {
  const { lists, release } = await acquireSharedLists({ uid: UID, api: await createCheckApi(UID) });
  await createSharedList(lists, { name: `Background ${Date.now()}`, titles: [] });
  const waiting = await lists.events.pendingEvents();
  await release();
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: BACKGROUND_TASK_MINUTES });
  await log("background check scheduled", { waiting: waiting.length });
}

export async function readBackgroundCheck(log: Log) {
  const { lists, release } = await acquireSharedLists({ uid: UID, api: await createCheckApi(UID) });
  const [count] = lists.db.all<{ lists: number }>(sql`SELECT count(*) AS lists FROM lists`);
  const { lastSyncAt } = await lists.events.state();
  const waiting = (await lists.events.pendingEvents()).length;
  await release();
  await log("background check", { ...count, waiting, lastSyncAt: lastSyncAt && new Date(lastSyncAt).toISOString() });
}

export async function stopBackgroundCheck(log: Log) {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
  await log("background check", "stopped");
}
