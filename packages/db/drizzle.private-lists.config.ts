import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/phone/private-lists.ts",
  out: "./migrations/private-lists",
});
