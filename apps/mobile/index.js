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

// The system can start the app without a screen, only to look for new dates.
require("./src/data-access-layer/library/alerts/background-refresh").defineBackgroundRefresh();

// `require` (not `import`) so it runs after the polyfill above; imports are hoisted.
require("expo-router/entry");
