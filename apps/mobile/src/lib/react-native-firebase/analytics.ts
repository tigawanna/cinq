import {
  getAnalytics,
  logEvent,
  logScreenView,
  setAnalyticsCollectionEnabled,
  setUserId,
} from "@react-native-firebase/analytics";
import { usePathname } from "expo-router";
import { useEffect } from "react";
import { isFirebaseEnabled } from "./config";

/** Dev builds stay out of the analytics data; preview and production report. */
function isAnalyticsEnabled() {
  return isFirebaseEnabled() && !__DEV__;
}

export async function registerAnalytics() {
  if (!isFirebaseEnabled()) return;
  await setAnalyticsCollectionEnabled(getAnalytics(), isAnalyticsEnabled());
}

export async function trackEvent(name: string, params?: Record<string, unknown>) {
  if (!isAnalyticsEnabled()) return;
  await logEvent(getAnalytics(), name, params);
}

export async function setAnalyticsUserId(userId: string | null) {
  if (!isAnalyticsEnabled()) return;
  await setUserId(getAnalytics(), userId);
}

/** Logs a screen_view for every expo-router path change. Mount once in the root layout. */
export function useAnalyticsScreenTracking() {
  const pathname = usePathname();

  useEffect(() => {
    void registerAnalytics();
  }, []);

  useEffect(() => {
    if (!isAnalyticsEnabled()) return;
    void logScreenView(getAnalytics(), { screen_name: pathname, screen_class: pathname });
  }, [pathname]);
}
