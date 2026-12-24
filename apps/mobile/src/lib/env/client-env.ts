import { z } from "zod";

const envSchema = z.object({
  /**
   * Base URL of the Cinq API (Hono on Cloudflare Workers). Optional: without it the app
   * gets everything from TMDB with the user's own key. `pnpm dev` fills it in.
   */
  EXPO_PUBLIC_API_URL: z.string().optional(),
});

export const clientEnv = envSchema.parse({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
});

/** Whether this build knows a Cinq server. If not, nothing that needs one is offered. */
export const hasCinqServer = Boolean(clientEnv.EXPO_PUBLIC_API_URL);
