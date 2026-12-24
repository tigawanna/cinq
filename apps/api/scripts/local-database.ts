import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";

const root = join(import.meta.dirname, "..");

/** An empty local D1 with the real migrations. It is gone after `dispose`. */
export async function createLocalDatabase() {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: join(root, "wrangler.jsonc"),
    persist: false,
  });
  const database = proxy.env.DB;
  for (const file of (await readdir(join(root, "migrations"))).sort()) {
    const sql = (await readFile(join(root, "migrations", file), "utf8")).replace(/--.*$/gm, "");
    const statements = sql.split(";").filter((part) => part.trim());
    await database.batch(statements.map((statement) => database.prepare(statement)));
  }
  return { database, dispose: proxy.dispose };
}
