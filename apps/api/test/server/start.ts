import { join } from "node:path";
import type { SqlDatabaseLike } from "../../src/lib/env";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createTestHarness } from "wrangler";

const PROJECT_ID = "cinq-test";

/** What a request did in D1. */
export interface Cost {
  calls: number;
  read: number;
  written: number;
}

/** The real Worker in Cloudflare's runtime on this computer, with an empty D1. Nothing leaves the computer. */
export async function startServer() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const server = createTestHarness({
    workers: [
      {
        configPath: join(import.meta.dirname, "wrangler.jsonc"),
        vars: {
          FIREBASE_PROJECT_ID: PROJECT_ID,
          PUBLIC_KEY: JSON.stringify(await exportJWK(publicKey)),
        },
      },
    ],
  });
  await server.listen();
  await server.getWorker().applyD1Migrations("DB");

  /** As Firebase gives it to someone who signed in. */
  const signIn = (uid: string, name = uid) => {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ name, auth_time: now - 60 })
      .setProtectedHeader({ alg: "RS256" })
      .setSubject(uid)
      .setAudience(PROJECT_ID)
      .setIssuer(`https://securetoken.google.com/${PROJECT_ID}`)
      .setIssuedAt(now - 60)
      .setExpirationTime(now + 3600)
      .sign(privateKey);
  };

  return {
    signIn,
    async request(
      path: string,
      { method = "GET", token, body }: { method?: string; token?: string; body?: unknown } = {},
    ) {
      const response = await server.fetch(path, {
        method,
        headers: {
          ...(token && { Authorization: `Bearer ${token}` }),
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      return {
        status: response.status,
        body: text ? (JSON.parse(text) as unknown) : undefined,
        cost: JSON.parse(response.headers.get("x-cost") ?? "null") as Cost,
      };
    },
    /** Looks in D1, past the API. */
    async query<T>(sql: string, ...params: unknown[]): Promise<T[]> {
      const { DB } = await server.getWorker<{ DB: SqlDatabaseLike }>().getEnv();
      const [answer] = await DB.batch<T>([DB.prepare(sql).bind(...params)]);
      return answer!.results;
    },
    logs: () => server.getLogs(),
    close: () => server.close(),
  };
}

export type Server = Awaited<ReturnType<typeof startServer>>;
