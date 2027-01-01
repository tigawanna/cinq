/// <reference types="node" />
import fs from "node:fs";
import path from "node:path";
import { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Build variants and their identifiers
 * ====================================
 *
 * | APP_VARIANT          | Android package / iOS bundle ID   | Name            | Store?  |
 * | -------------------- | --------------------------------- | --------------- | ------- |
 * | production (or unset)| com.tigawanna.cinq                | Cinq            | YES     |
 * | preview              | com.tigawanna.cinq.preview        | Cinq (Preview)  | never   |
 * | development          | com.tigawanna.cinq.development    | Cinq (Dev)      | never   |
 *
 * Rules (learned the hard way on GeoKenya, where development was the fallback and
 * a `.dev` package ended up registered as the permanent Play Store listing):
 *
 * 1. The FALLBACK is production. An unset APP_VARIANT always yields the clean
 *    store ID, so the Play/App Store listing can never be created under a
 *    suffixed ID by accident.
 * 2. Non-production IDs always carry an unambiguous suffix (`.development`,
 *    `.preview`), never `.dev`, so nobody mistakes one for the other.
 * 3. An unknown APP_VARIANT (typo such as "prod" or "dev") FAILS the build
 *    instead of silently falling into some branch.
 * 4. Store package names are immutable once uploaded. Never change
 *    PRODUCTION_APP_ID after the first Play/App Store upload.
 * 5. Only `eas build --profile production` goes to a store. eas.json sets
 *    APP_VARIANT explicitly on every profile.
 */
const VARIANTS = ["development", "preview", "production"] as const;
type AppVariant = (typeof VARIANTS)[number];

const PRODUCTION_APP_ID = "com.tigawanna.cinq";
const APP_NAME = "Cinq";
const SCHEME = "cinq";
/**
 * EAS project. The slug must match the expo.dev project that owns
 * EAS_PROJECT_ID, otherwise `eas build` refuses to run.
 *
 * Project: https://expo.dev/accounts/tigawana/projects/cinq
 * (dynamic config: eas init cannot write this ID itself, so it lives here).
 */
const EAS_SLUG = "cinq";
const EAS_PROJECT_ID: string | undefined = "1f39c1de-6a79-4132-b5ba-d213109f9840";

const VARIANT_CONFIG: Record<AppVariant, { appId: string; name: string }> = {
  production: { appId: PRODUCTION_APP_ID, name: APP_NAME },
  preview: { appId: `${PRODUCTION_APP_ID}.preview`, name: `${APP_NAME} (Preview)` },
  development: { appId: `${PRODUCTION_APP_ID}.development`, name: `${APP_NAME} (Dev)` },
};

const resolveVariant = (raw: string | undefined): AppVariant => {
  const value = raw?.trim();
  if (!value) return "production";
  if ((VARIANTS as readonly string[]).includes(value)) return value as AppVariant;
  throw new Error(
    `[app.config] Unknown APP_VARIANT "${value}". Use one of: ${VARIANTS.join(", ")} (unset = production).`,
  );
};

const GOOGLE_SERVICES_FILE = "./google-services.json";

/**
 * Firebase is enabled for a variant only when google-services.json registers
 * that variant's Android package. Otherwise the google-services Gradle plugin
 * fails the build with "No matching client found for package name".
 */
const hasFirebaseClient = (packageName: string) => {
  const file = path.resolve(__dirname, GOOGLE_SERVICES_FILE);
  if (!fs.existsSync(file)) return false;
  try {
    const json = JSON.parse(fs.readFileSync(file, "utf8")) as {
      client?: { client_info?: { android_client_info?: { package_name?: string } } }[];
    };
    return (json.client ?? []).some(
      (c) => c.client_info?.android_client_info?.package_name === packageName,
    );
  } catch {
    return false;
  }
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = resolveVariant(process.env.APP_VARIANT);
  const { appId, name } = VARIANT_CONFIG[variant];
  const useFirebase = hasFirebaseClient(appId);

  console.log(
    `\n[app.config] APP_VARIANT=${variant} -> ${appId} ("${name}") firebase=${useFirebase}\n`,
  );

  const plugins: NonNullable<ExpoConfig["plugins"]> = [
    "@react-native-vector-icons/material-icons",
    "@react-native-vector-icons/material-design-icons",
    "expo-router",
    "expo-background-task",
    "expo-secure-store",
    "expo-web-browser",
    "expo-font",
    "expo-image",
    ["expo-notifications", { icon: "./assets/images/android-icon-monochrome.png", color: "#3d3846" }],
    "expo-status-bar",
    "expo-sqlite",
    "./plugins/with-android-gradle",
    [
      "expo-build-properties",
      {
        android: {
          // Firebase Android SDK (BoM 35.x) ships Kotlin 2.4 metadata; the
          // Kotlin 2.2 compiler can't read it, so pin Kotlin to 2.3+.
          kotlinVersion: "2.3.20",
        },
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#3d3846",
      },
    ],
  ];

  if (useFirebase) {
    plugins.push("@react-native-firebase/app");
    plugins.push("@react-native-firebase/crashlytics");
    plugins.push("@react-native-firebase/auth");
    plugins.push("@react-native-firebase/analytics");
  }

  return {
    ...config,
    name,
    slug: EAS_SLUG,
    scheme: SCHEME,
    version: "1.0.0",
    // Follows the window: Google Play asks for it on foldables and tablets, and Android 16 ignores a lock there anyway.
    orientation: "default",
    icon: "./assets/images/icon.png",
    userInterfaceStyle: "automatic",
    ios: {
      supportsTablet: true,
      bundleIdentifier: appId,
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/images/adaptive-icon.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      googleServicesFile: useFirebase ? GOOGLE_SERVICES_FILE : undefined,
      package: appId,
      // Cinq has no ads and never draws over other apps. Libraries ask for these. React Native's own
      // tools use the second one, so the development app keeps it.
      blockedPermissions: [
        "com.google.android.gms.permission.AD_ID",
        "android.permission.ACCESS_ADSERVICES_AD_ID",
        "android.permission.ACCESS_ADSERVICES_ATTRIBUTION",
        ...(variant === "development" ? [] : ["android.permission.SYSTEM_ALERT_WINDOW"]),
      ],
    },
    web: {
      output: "static",
      favicon: "./assets/images/favicon.png",
    },
    plugins,
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    runtimeVersion: {
      policy: "appVersion",
    },
    ...(EAS_PROJECT_ID ? { updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` } } : {}),
    extra: {
      appVariant: variant,
      firebaseEnabled: useFirebase,
      router: {},
      ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
    },
  };
};
