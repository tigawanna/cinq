import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

/** Node tests for code that doesn't render. Native modules are mocked per test. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"] },
});
