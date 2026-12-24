import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach } from "node:test";
import { getPlatformProxy } from "wrangler";
import { openDevice, type Device } from "../src/device.ts";
import { createApp, type Meter } from "../src/server.ts";

/** A real local D1 (workerd), the real Hono app, and phones with real SQLite files. */
export function useWorld() {
  const meter: Meter = { read: 0, written: 0, calls: 0 };
  const hooks: { beforeCommit?: () => Promise<void> } = {};
  const devices: Device[] = [];
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let dir: string;

  const app = createApp({
    authenticate: (request) => request.headers.get("x-test-uid"),
    meter,
    beforeCommit: async () => hooks.beforeCommit?.(),
    pageSize: 7, // small, so paging is exercised
  });

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "shared-lists-"));
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: join(import.meta.dirname, "../wrangler.jsonc"),
      persist: false,
    });
    const schema = await readFile(join(import.meta.dirname, "../schema.sql"), "utf8");
    const statements = schema
      .replace(/--.*$/gm, "")
      .split(/;\s*\n(?!END)(?!\s+UPDATE)/)
      .map((sql) => sql.trim())
      .filter(Boolean);
    await proxy.env.DB.batch(statements.map((sql) => proxy.env.DB.prepare(sql)));
  });
  beforeEach(() => {
    hooks.beforeCommit = undefined;
  });
  after(async () => {
    for (const device of devices) await device.close();
    await proxy.dispose();
    await rm(dir, { recursive: true });
  });

  return {
    meter,
    hooks,
    db: () => proxy.env.DB,
    phone: async (uid: string, name = uid) => {
      const device = await openDevice({
        dir,
        name: `${name}-${devices.length}`,
        uid,
        send: async (path, init) => app.request(path, init, proxy.env),
      });
      devices.push(device);
      return device;
    },
  };
}
