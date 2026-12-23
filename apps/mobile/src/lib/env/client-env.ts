import { z } from "zod";

const envSchema = z.object({
  /**
   * Base URL of the Cinq API (Hono on Cloudflare Workers).
   * The default points at `wrangler dev` (port 8787) as seen from the Android
   * emulator, where 10.0.2.2 is the host machine's loopback.
   */
  EXPO_PUBLIC_API_URL: z.string().default("http://10.0.2.2:8787"),
});

export const clientEnv = envSchema.parse({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
});
