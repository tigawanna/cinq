import { isCrashlyticsEnabled } from "../config";

async function loadCrashlytics() {
  const crashlytics = await import("@react-native-firebase/crashlytics");
  return { ...crashlytics, instance: crashlytics.getCrashlytics() };
}

export async function logError(error: Error, context?: string) {
  if (!isCrashlyticsEnabled()) {
    return;
  }

  const { instance, log, recordError } = await loadCrashlytics();
  if (context) {
    log(instance, `Error in ${context}`);
  }
  recordError(instance, error);
}

export async function setUserId(userId: string) {
  if (!isCrashlyticsEnabled()) {
    return;
  }

  const { instance, setUserId: setCrashlyticsUserId } = await loadCrashlytics();
  await setCrashlyticsUserId(instance, userId);
}

export async function setAttribute(key: string, value: string) {
  if (!isCrashlyticsEnabled()) {
    return;
  }

  const { instance, setAttribute: setCrashlyticsAttribute } = await loadCrashlytics();
  await setCrashlyticsAttribute(instance, key, value);
}

export async function log(message: string) {
  if (!isCrashlyticsEnabled()) {
    return;
  }

  const { instance, log: logCrashlytics } = await loadCrashlytics();
  logCrashlytics(instance, message);
}

export async function testCrash() {
  if (!isCrashlyticsEnabled()) {
    return;
  }

  const { instance, log: logCrashlytics, crash } = await loadCrashlytics();
  logCrashlytics(instance, "Testing crash from development");
  crash(instance);
}
