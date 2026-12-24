import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { vi } from "vite-plus/test";
import app from "../src/index";
import type { Bindings, RateLimiterLike } from "../src/lib/env";

export const FAKE_KEY = "fakev3key0123456789abcdef0123456";
export const PROJECT_ID = "cinq-test";

export function makeEnv(overrides: Partial<Bindings> = {}): Bindings {
  return { TMDB_API_KEY: FAKE_KEY, FIREBASE_PROJECT_ID: PROJECT_ID, ...overrides };
}

export function makeLimiter(success = true) {
  const limit = vi.fn<RateLimiterLike["limit"]>(async () => ({ success }));
  return { limit } satisfies RateLimiterLike;
}

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Mocks global fetch; returns the mock so tests can inspect TMDB URLs. */
export function mockTmdb(
  body: unknown = { page: 1, results: [], total_pages: 1, total_results: 0 },
  status = 200,
) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    jsonResponse(body, status),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function calledUrl(fetchMock: ReturnType<typeof mockTmdb>, n = 0): URL {
  const call = fetchMock.mock.calls[n];
  if (!call) throw new Error(`fetch call ${n} not made`);
  const input = call[0] as RequestInfo | URL;
  return new URL(input instanceof Request ? input.url : input.toString());
}

/** In-memory stand-in for `caches.default`. */
export function stubCaches() {
  const store = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (req: Request) => store.get(req.url)?.clone()),
    put: vi.fn(async (req: Request, res: Response) => {
      store.set(req.url, res);
    }),
  };
  vi.stubGlobal("caches", { default: cache });
  return { store, cache };
}

export function makeCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil: (p: Promise<unknown>) => void pending.push(p),
      passThroughOnException: () => {},
      props: {},
    },
    flush: () => Promise.all(pending),
  };
}

export async function request(
  path: string,
  { env = makeEnv(), headers = {} as Record<string, string>, ctx = makeCtx().ctx } = {},
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return app.request(path, { headers }, env, ctx as any);
}

/* ---------- JWT helpers ---------- */

export interface Signer {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}

export async function makeSigner(): Promise<Signer> {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  await exportJWK(publicKey); // sanity: key is usable as a JWK
  return { privateKey, publicKey };
}

export async function signToken(
  signer: Signer,
  {
    sub = "user-123",
    email = "a@example.com",
    name = undefined as string | undefined,
    aud = PROJECT_ID,
    iss = `https://securetoken.google.com/${PROJECT_ID}`,
    expSecondsFromNow = 3600,
    authTimeOffset = -60,
  }: Partial<{
    sub: string;
    email: string;
    name: string;
    aud: string;
    iss: string;
    expSecondsFromNow: number;
    authTimeOffset: number;
  }> = {},
) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email, name, auth_time: now + authTimeOffset })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setSubject(sub)
    .setAudience(aud)
    .setIssuer(iss)
    .setIssuedAt(now - 60)
    .setExpirationTime(now + expSecondsFromNow)
    .sign(signer.privateKey);
}
