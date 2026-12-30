import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";
import { t } from "@/locales/text";
import type { Notifier } from "./plan-alerts";

const CHANNEL = "releases";

/** Android needs the channel to exist before it asks for permission. */
async function createChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: t("alerts.releases"),
    description: t("alerts.channelDescription"),
    importance: AndroidImportance.DEFAULT,
  });
}

export const phoneNotifier: Notifier = {
  schedule: ({ id, title, body, fireAt, media_type, media_id }) =>
    Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, data: { media_type, media_id } },
      trigger:
        fireAt === null
          ? { channelId: CHANNEL }
          : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt, channelId: CHANNEL },
    }),
  cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
  waiting: async () => (await Notifications.getAllScheduledNotificationsAsync()).map(({ identifier }) => identifier),
};

/** Whether the system lets the app show notifications. */
export async function areNotificationsAllowed() {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks if the system still lets us ask. False means: only the phone's settings can change it. */
export async function askForNotifications() {
  await createChannel();
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Otherwise an alert stays silent while the app is open. */
export function showAlertsInApp() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}
