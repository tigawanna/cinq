import { createRemoteJWKSet, errors, jwtVerify, type CryptoKey, type JWTVerifyGetKey } from "jose";
import { createMiddleware } from "hono/factory";
import type { AppEnv, AuthUser } from "../lib/env";
import { ApiError } from "../lib/errors";

export const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

type KeySource = JWTVerifyGetKey | CryptoKey;

// Module scope: one JWKS cache per isolate, shared across requests.
let keySource: KeySource | null = null;

function getKeySource(): KeySource {
  keySource ??= createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  return keySource;
}

/** Test hook: verify against a local key (or key resolver). Pass null to restore the JWKS. */
export function setFirebaseKeySource(source: KeySource | null) {
  keySource = source;
}

const unauthorized = (message: string) => new ApiError(401, "unauthorized", message);

export async function verifyFirebaseIdToken(token: string, projectId: string): Promise<AuthUser> {
  const source = getKeySource();
  const options = {
    algorithms: ["RS256"],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    clockTolerance: 5,
  };
  let payload;
  try {
    const result =
      typeof source === "function"
        ? await jwtVerify(token, source, options)
        : await jwtVerify(token, source, options);
    payload = result.payload;
  } catch (err) {
    if (err instanceof errors.JWTExpired) throw unauthorized("Token expired");
    if (
      err instanceof errors.JWKSTimeout ||
      (err instanceof errors.JOSEError && err.code === "ERR_JOSE_GENERIC") ||
      (err instanceof Error && !(err instanceof errors.JOSEError))
    ) {
      // Could not fetch Google's signing keys; not the client's fault.
      throw new ApiError(503, "auth_unavailable", "Token verification is temporarily unavailable");
    }
    throw unauthorized("Invalid token");
  }

  const sub = payload.sub;
  if (typeof sub !== "string" || sub.length === 0) throw unauthorized("Invalid token subject");
  const authTime = payload.auth_time;
  const now = Math.floor(Date.now() / 1000);
  if (typeof authTime !== "number" || authTime > now + 5) throw unauthorized("Invalid auth_time");

  const user: AuthUser = { uid: sub, expiresAt: payload.exp ?? now };
  if (typeof payload.email === "string" && payload.email) user.email = payload.email;
  if (typeof payload.name === "string" && payload.name) user.name = payload.name;
  return user;
}

/** The person a request says it is from. Null: it has no token. A bad token throws. */
export async function readUser(
  request: Request,
  projectId: string | undefined,
): Promise<AuthUser | null> {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match?.[1]) throw unauthorized("Authorization header must be: Bearer <token>");
  if (!projectId?.trim()) {
    throw new ApiError(503, "auth_unavailable", "Auth is not configured on the server");
  }
  return verifyFirebaseIdToken(match[1], projectId.trim());
}

/**
 * Optional Firebase auth. No header: anonymous (`user = null`).
 * Header present but bad: 401, so the client knows to refresh its token.
 */
export const firebaseAuth = createMiddleware<AppEnv>(async (c, next) => {
  c.set("user", await readUser(c.req.raw, c.env.FIREBASE_PROJECT_ID));
  return next();
});
