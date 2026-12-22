import { useEffect } from "react";
import { Platform } from "react-native";
import { getAppVariant, isCrashlyticsEnabled } from "../config";

export async function registerCrashalytics() {
  if (!isCrashlyticsEnabled()) {
    return;
  }

  const {
    getCrashlytics,
    setAttribute,
    setCrashlyticsCollectionEnabled,
  } = await import("@react-native-firebase/crashlytics");

  const crashlytics = getCrashlytics();
  setCrashlyticsCollectionEnabled(crashlytics, true);
  setAttribute(crashlytics, "framework", "expo");
  setAttribute(crashlytics, "platform", Platform.OS);
  setAttribute(crashlytics, "environment", getAppVariant());
}

export function useRegisterCrashalytics() {
  useEffect(() => {
    void registerCrashalytics();
  }, []);
}
