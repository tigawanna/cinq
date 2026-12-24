// App entry. Polyfills must load before expo-router evaluates any route module.
//
// Hermes has no Web Crypto, but @tanstack/db generates UUIDs (transactions, ids)
// and collections are created at module load (src/data-access-layer/tmdb/collections.ts),
// so expose expo-crypto's implementations on globalThis.crypto first.
import * as ExpoCrypto from "expo-crypto";

if (typeof globalThis.crypto !== "object" || globalThis.crypto === null) {
  globalThis.crypto = {};
}
if (typeof globalThis.crypto.getRandomValues !== "function") {
  globalThis.crypto.getRandomValues = ExpoCrypto.getRandomValues;
}
if (typeof globalThis.crypto.randomUUID !== "function") {
  globalThis.crypto.randomUUID = ExpoCrypto.randomUUID;
}

// The system can start the app without a screen, only to sync or to look for new dates.
require("./src/data-access-layer/event-sourced-sqlite/shared-lists/background-task").defineBackgroundSync();
require("./src/data-access-layer/event-sourced-sqlite/alerts/background-refresh").defineBackgroundRefresh();
if (require("./src/lib/react-native-firebase/config").getAppVariant() !== "production") {
  require("./src/components/benchmark/sync-check/background-check").defineBackgroundCheck();
}

// `require` (not `import`) so it runs after the polyfill above; imports are hoisted.
require("expo-router/entry");
