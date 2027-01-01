/** The API as it is, with two additions for tests: it trusts their key, and tells what each request cost. */
import { importJWK, type CryptoKey } from "jose";
import app from "../../src/index";
import type { Bindings, SqlDatabaseLike } from "../../src/lib/env";
import { setFirebaseKeySource } from "../../src/middleware/auth";

interface TestEnv extends Bindings {
  DB: SqlDatabaseLike;
  PUBLIC_KEY: string;
}

export default {
  async fetch(request: Request, env: TestEnv, ctx: ExecutionContext) {
    setFirebaseKeySource((await importJWK(JSON.parse(env.PUBLIC_KEY), "RS256")) as CryptoKey);
    const cost = { calls: 0, read: 0, written: 0 };
    const DB: SqlDatabaseLike = {
      prepare: (sql) => env.DB.prepare(sql),
      batch: async <T>(statements: Parameters<SqlDatabaseLike["batch"]>[0]) => {
        cost.calls += 1;
        const results = (await env.DB.batch<T>(statements)) as D1Result<T>[];
        for (const { meta } of results) {
          cost.read += meta.rows_read;
          cost.written += meta.rows_written;
        }
        return results;
      },
    };
    const response = new Response(...(await copy(await app.fetch(request, { ...env, DB }, ctx))));
    response.headers.set("x-cost", JSON.stringify(cost));
    return response;
  },
};

const copy = async ({ status, headers, body }: Response) =>
  [body, { status, headers: new Headers(headers) }] as const;
