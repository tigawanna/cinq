import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { showAlertsInApp } from "@/data-access-layer/event-sourced-sqlite/alerts/notifications";
import { useReleaseAlerts } from "@/data-access-layer/event-sourced-sqlite/alerts/queries";

showAlertsInApp();

/** Plans release alerts while the app is open, and opens the title when one is tapped. Renders nothing. */
export function ReleaseAlerts() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  useReleaseAlerts();

  useEffect(() => {
    if (!response) return;
    // Or the next start would open it again.
    Notifications.clearLastNotificationResponse();
    const { media_type: type, media_id: id } = response.notification.request.content.data ?? {};
    if ((type !== "movie" && type !== "tv") || typeof id !== "number") return;
    router.push({ pathname: "/[type]/[id]", params: { type, id: String(id) } });
  }, [response, router]);

  return null;
}
