const fs = require("node:fs");

// Runs before an EAS build. The local profiles use their own temporary folder, and the
// compiler fails when it isn't there.
if (process.env.TMPDIR) fs.mkdirSync(process.env.TMPDIR, { recursive: true });

// The API address is optional: without it the app uses TMDB with the user's own key, and
// doesn't offer the server. But a local address would only work on the developer's network.
const variant = process.env.APP_VARIANT || "production";
const url = process.env.EXPO_PUBLIC_API_URL ?? "";

if (!url) {
  console.log(`[check-build-env] no EXPO_PUBLIC_API_URL: this ${variant} build works without a Cinq server`);
} else if (variant !== "development" && !url.startsWith("https://")) {
  console.error(`[check-build-env] EXPO_PUBLIC_API_URL must be an https address for a ${variant} build.`);
  console.error(`  It is "${url}". Change it, or leave it out to build without a server.`);
  process.exit(1);
}
