import { createMiddleware } from "hono/factory";
import type { AppEnv, AuthUser, Bindings, RateLimiterLike } from "../lib/env";
import { RATE_LIMIT_PERIOD_SECONDS } from "../lib/env";
import { ApiError } from "../lib/errors";

export const RATE_LIMIT_EXEMPT = new Set(["/v1/health"]);

export interface LimiterChoice {
  binding: "ANON_RATE_LIMITER" | "USER_RATE_LIMITER";
  key: string;
  limiter: RateLimiterLike | undefined;
}

/** Signed-in users get their own (higher) bucket keyed by uid; everyone else by IP. */
export function chooseLimiter(
  env: Bindings,
  user: AuthUser | null,
  ip: string | undefined,
): LimiterChoice {
  if (user)
    return { binding: "USER_RATE_LIMITER", key: `uid:${user.uid}`, limiter: env.USER_RATE_LIMITER };
  return {
    binding: "ANON_RATE_LIMITER",
    key: `ip:${ip || "unknown"}`,
    limiter: env.ANON_RATE_LIMITER,
  };
}

const warned = new Set<string>();

export const rateLimit = createMiddleware<AppEnv>(async (c, next) => {
  if (c.req.method === "OPTIONS" || RATE_LIMIT_EXEMPT.has(c.req.path)) return next();

  const choice = chooseLimiter(c.env, c.var.user, c.req.header("cf-connecting-ip"));
  if (!choice.limiter) {
    if (!warned.has(choice.binding)) {
      warned.add(choice.binding);
      console.warn(`${choice.binding} binding missing: rate limiting disabled`);
    }
    return next();
  }

  const { success } = await choice.limiter.limit({ key: choice.key });
  if (!success) {
    throw new ApiError(429, "rate_limited", "Too many requests", RATE_LIMIT_PERIOD_SECONDS);
  }
  return next();
});
