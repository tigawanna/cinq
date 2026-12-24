import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/phone/shared-lists.ts",
  out: "./migrations/shared-lists",
});
