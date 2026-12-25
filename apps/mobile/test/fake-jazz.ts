import { createJazzClient } from "jazz-tools/client";
import type { LibraryDb } from "@/data-access-layer/library/jazz";

/**
 * Jazz as the phone has it, in memory: Node has no store that survives a restart. With a server it
 * is a phone that is signed in, otherwise a phone on its own.
 */
export async function openPhone(server?: { url: string; token: string }) {
  let key: string | null = null;
  const store = { read: async () => key, update: async (change: (now: string | null) => string | null) => void (key = change(key)) };
  // Node's default client has no store and always asks the server.
  const localFirst = { client: () => import("jazz-tools/local-first"), driver: { type: "memory" } } as const;
  const session = server
    ? await createJazzClient({ serverUrl: server.url, bearer: () => server.token, ...localFirst })
    : await createJazzClient({ serverUrl: null, initial: "device", store, ...localFirst });
  if (server) await session.refresh();
  const db: LibraryDb = { db: session.db, account: session.getSnapshot().user!.accountId };
  return { db, close: () => session.close() };
}

export type Phone = Awaited<ReturnType<typeof openPhone>>;
