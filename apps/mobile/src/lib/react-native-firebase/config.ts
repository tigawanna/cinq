import Constants from "expo-constants";

/**
 * True when this build was configured with Firebase (app.config.ts sets
 * `extra.firebaseEnabled` when google-services.json registers the variant's
 * package). Native Firebase modules are always linked, but calling them in a
 * build without a default Firebase app throws, so every helper checks this.
 */
export function isFirebaseEnabled(): boolean {
  return Constants.expoConfig?.extra?.firebaseEnabled === true;
}

/** The APP_VARIANT the build was made with (development | preview | production). */
export function getAppVariant(): string {
  return (Constants.expoConfig?.extra?.appVariant as string | undefined) ?? "production";
}

/**
 * Crash reports come from release builds that have Firebase configured, testers'
 * preview builds included. The `environment` attribute tells the two apart.
 */
export function isCrashlyticsEnabled(): boolean {
  return isFirebaseEnabled() && getAppVariant() !== "development" && !__DEV__;
}
