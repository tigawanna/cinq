import { z } from "zod";

const envSchema = z.object({
  /**
   * Base URL of the Cinq API (Hono on Cloudflare Workers). Optional: without it the app
   * gets everything from TMDB with the user's own key. `pnpm dev` fills it in.
   */
  EXPO_PUBLIC_API_URL: z.string().optional(),
  /** "1" when that server keeps accounts. Only the one on your own computer does: see step 2 in `DATA-MODEL.md`. */
  EXPO_PUBLIC_ACCOUNTS: z.string().optional(),
});

export const clientEnv = envSchema.parse({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_ACCOUNTS: process.env.EXPO_PUBLIC_ACCOUNTS,
});

/** Whether this build knows a Cinq server. If not, nothing that needs one is offered. */
export const hasCinqServer = Boolean(clientEnv.EXPO_PUBLIC_API_URL);

/** Whether that server keeps accounts. The one of the beta only answers for TMDB, so signing in stays hidden. */
export const hasAccounts = hasCinqServer && clientEnv.EXPO_PUBLIC_ACCOUNTS === "1";
