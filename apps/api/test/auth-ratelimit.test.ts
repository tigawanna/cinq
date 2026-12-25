import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { setFirebaseKeySource } from "../src/middleware/auth";
import { chooseLimiter } from "../src/middleware/rate-limit";
import {
  makeEnv,
  makeLimiter,
  makeSigner,
  mockTmdb,
  PROJECT_ID,
  request,
  signToken,
  type Signer,
} from "./helpers";

let signer: Signer;
let otherSigner: Signer;

beforeAll(async () => {
  signer = await makeSigner();
  otherSigner = await makeSigner();
  setFirebaseKeySource(signer.publicKey);
});
afterAll(() => setFirebaseKeySource(null));
afterEach(() => vi.unstubAllGlobals());

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Uses the limiters to observe which user (if any) the request was attributed to. */
function envWithLimiters() {
  const anon = makeLimiter(true);
  const user = makeLimiter(true);
  return { env: makeEnv({ ANON_RATE_LIMITER: anon, USER_RATE_LIMITER: user }), anon, user };
}

describe("Firebase auth (optional)", () => {
  it("no header: anonymous, IP bucket", async () => {
    mockTmdb();
    const { env, anon, user } = envWithLimiters();
    const res = await request("/v1/tmdb/discover/movie", {
      env,
      headers: { "cf-connecting-ip": "1.2.3.4" },
    });
    expect(res.status).toBe(200);
    expect(anon.limit).toHaveBeenCalledWith({ key: "ip:1.2.3.4" });
    expect(user.limit).not.toHaveBeenCalled();
  });

  it("valid token sets the user and uses the uid bucket", async () => {
    mockTmdb();
    const { env, anon, user } = envWithLimiters();
    const token = await signToken(signer, { sub: "uid-42" });
    const res = await request("/v1/tmdb/discover/movie", { env, headers: bearer(token) });
    expect(res.status).toBe(200);
    expect(user.limit).toHaveBeenCalledWith({ key: "uid:uid-42" });
    expect(anon.limit).not.toHaveBeenCalled();
  });

  it.each([
    ["expired", () => signToken(signer, { expSecondsFromNow: -3600 })],
    ["wrong audience", () => signToken(signer, { aud: "someone-else" })],
    ["wrong issuer", () => signToken(signer, { iss: "https://securetoken.google.com/other" })],
    ["wrong signing key", () => signToken(otherSigner)],
    ["empty sub", () => signToken(signer, { sub: "" })],
    ["auth_time in the future", () => signToken(signer, { authTimeOffset: 3600 })],
    ["garbage", async () => "not.a.jwt"],
  ])("%s token: 401 (not downgraded to anonymous)", async (_name, make) => {
    const fetchMock = mockTmdb();
    const { env, anon, user } = envWithLimiters();
    const res = await request("/v1/tmdb/discover/movie", { env, headers: bearer(await make()) });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: "unauthorized" } });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(anon.limit).not.toHaveBeenCalled();
    expect(user.limit).not.toHaveBeenCalled();
  });

  it("malformed Authorization header: 401", async () => {
    mockTmdb();
    const res = await request("/v1/tmdb/discover/movie", {
      headers: { Authorization: "Basic abc" },
    });
    expect(res.status).toBe(401);
  });

  it("an HS256 token is rejected (RS256 only)", async () => {
    const { SignJWT } = await import("jose");
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ auth_time: now })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("x")
      .setAudience(PROJECT_ID)
      .setIssuer(`https://securetoken.google.com/${PROJECT_ID}`)
      .setExpirationTime(now + 60)
      .sign(new TextEncoder().encode("0123456789abcdef0123456789abcdef"));
    mockTmdb();
    const res = await request("/v1/tmdb/discover/movie", { headers: bearer(token) });
    expect(res.status).toBe(401);
  });
});

describe("rate limiting", () => {
  it("chooseLimiter picks the right binding and key", () => {
    const env = makeEnv({ ANON_RATE_LIMITER: makeLimiter(), USER_RATE_LIMITER: makeLimiter() });
    expect(chooseLimiter(env, null, "9.9.9.9")).toMatchObject({
      binding: "ANON_RATE_LIMITER",
      key: "ip:9.9.9.9",
    });
    expect(chooseLimiter(env, null, undefined)).toMatchObject({ key: "ip:unknown" });
    expect(chooseLimiter(env, { expiresAt: 0, uid: "u1" }, "9.9.9.9")).toMatchObject({
      binding: "USER_RATE_LIMITER",
      key: "uid:u1",
    });
  });

  it("anonymous over the limit: 429 with Retry-After", async () => {
    const fetchMock = mockTmdb();
    const env = makeEnv({
      ANON_RATE_LIMITER: makeLimiter(false),
      USER_RATE_LIMITER: makeLimiter(true),
    });
    const res = await request("/v1/tmdb/discover/movie", { env });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(await res.json()).toEqual({
      error: { code: "rate_limited", message: "Too many requests", retryAfter: 60 },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signed-in user is not affected by the exhausted anon bucket", async () => {
    mockTmdb();
    const env = makeEnv({
      ANON_RATE_LIMITER: makeLimiter(false),
      USER_RATE_LIMITER: makeLimiter(true),
    });
    const res = await request("/v1/tmdb/discover/movie", {
      env,
      headers: bearer(await signToken(signer)),
    });
    expect(res.status).toBe(200);
  });

  it("signed-in user over the limit: 429", async () => {
    mockTmdb();
    const env = makeEnv({
      ANON_RATE_LIMITER: makeLimiter(true),
      USER_RATE_LIMITER: makeLimiter(false),
    });
    const res = await request("/v1/tmdb/trending/tv", {
      env,
      headers: bearer(await signToken(signer)),
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("/v1/health is exempt", async () => {
    const limiter = makeLimiter(false);
    const res = await request("/v1/health", { env: makeEnv({ ANON_RATE_LIMITER: limiter }) });
    expect(res.status).toBe(200);
    expect(limiter.limit).not.toHaveBeenCalled();
  });

  it("missing binding: request allowed, warns once", async () => {
    mockTmdb();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await request("/v1/tmdb/discover/movie")).status).toBe(200);
    expect((await request("/v1/tmdb/discover/tv")).status).toBe(200);
    expect(warn.mock.calls.filter((c) => String(c[0]).includes("ANON_RATE_LIMITER"))).toHaveLength(
      1,
    );
    warn.mockRestore();
  });
});
