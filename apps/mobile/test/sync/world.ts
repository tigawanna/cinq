import { startServer, type Cost } from "@cinq/api/test-server";
import type { OutboundEvent, PullResponse, PushResponse } from "event-sourced-sqlite";
import type { ItemRow, ListRow } from "@/data-access-layer/library/database/tables";
import { createTransport } from "@/data-access-layer/library/sync/transport";
import { ApiError } from "@/data-access-layer/api/errors";
import { expect } from "vite-plus/test";
import { openPhone } from "../fake-sqlite";

export const movie = (id: number, title = `Movie ${id}`) => ({
  id,
  media_type: "movie" as const,
  title,
  poster_path: null,
  backdrop_path: null,
});

/** Until nobody has anything new for the others. */
export async function settle(...phones: SyncedPhone[]) {
  for (let round = 0; round < 3; round += 1) for (const phone of phones) await phone.sync();
}

/** The real server on this computer, and any number of phones that run the app's own code. */
export async function createWorld() {
  const server = await startServer();
  const phones: { close: () => Promise<void> }[] = [];

  async function phone(uid: string, name = uid) {
    const settings = {
      token: await server.signIn(uid, name),
      online: true,
      /** The server does what it is asked, but the phone never hears of it. */
      loseAnswers: 0,
      /** How far its clock is off. */
      clockMs: 0,
    };
    const requests: { path: string; status: number; cost: Cost }[] = [];

    async function call<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
      if (!settings.online) throw new ApiError({ status: 0, code: "network_error", message: "Network request failed" });
      const answer = await server.request(path, { ...options, token: settings.token });
      requests.push({ path: `${options.method ?? "GET"} ${path.split("?")[0]}`, status: answer.status, cost: answer.cost });
      if (options.method === "POST" && settings.loseAnswers > 0) {
        settings.loseAnswers -= 1;
        throw new ApiError({ status: 0, code: "network_error", message: "Network request failed" });
      }
      if (answer.status < 300) return answer.body as T;
      const { error } = answer.body as { error: { code: string; message: string } };
      throw new ApiError({ status: answer.status, ...error });
    }

    const opened = await openPhone(
      createTransport({
        get: <T,>(path: string, { params }: { params?: Record<string, number> }) =>
          call<PullResponse>(`${path}?${new URLSearchParams(Object.entries(params ?? {}).map(([k, v]) => [k, String(v)]))}`) as Promise<T>,
        post: <T,>(path: string, events: unknown) =>
          call<PushResponse>(path, {
            method: "POST",
            body: (events as OutboundEvent[]).map((event) => ({ ...event, timestamp: event.timestamp + settings.clockMs })),
          }) as Promise<T>,
      }),
    );
    phones.push(opened);

    return {
      uid,
      get db() {
        return opened.db;
      },
      settings,
      requests,
      call,
      async sync() {
        const result = await opened.db.events.sync();
        if (result.pushError) throw result.pushError;
        return result;
      },
      lists: () => opened.db.rows("lists").then((rows) => rows.sort((a, b) => a.id.localeCompare(b.id))),
      items: () => opened.db.rows("list_items").then((rows) => rows.sort((a, b) => a.key.localeCompare(b.key))),
      /** Someone else signs in on this phone. `joins`: and wants to have the lists that are on it. */
      async signIn(other: string, { joins = false } = {}) {
        settings.token = await server.signIn(other);
        if (!joins) return;
        // As `OtherAccountScreen` does.
        await call("/v1/account", { method: "PUT" });
        await opened.restart({ joinsAccount: true });
      },
      /** What the settings of a list will do. */
      share: (id: string, { visibility, show_status }: Partial<Pick<ListRow, "visibility" | "show_status">>) =>
        opened.db.write((tx) =>
          tx.run("lists", "UPDATE lists SET visibility = ifnull(?, visibility), show_status = ifnull(?, show_status) WHERE id = ?", [
            visibility ?? null,
            show_status === undefined ? null : Number(show_status),
            id,
          ]),
        ),
    };
  }

  /** What the server has, without what was deleted. */
  const stored = async (uid: string) => ({
    lists: await server.query<ListRow & { seq: number; item_count: number }>("SELECT * FROM lists WHERE owner_uid = ? AND NOT is_deleted ORDER BY id", uid),
    items: await server.query<ItemRow & { seq: number }>("SELECT * FROM list_items WHERE owner_uid = ? AND NOT is_deleted ORDER BY key", uid),
  });

  type Phone = Awaited<ReturnType<typeof phone>>;
  return {
    server,
    phone,
    stored,
    /** The phones and the server have the same, and nothing is left to send. */
    async expectSame(uid: string, ...those: Phone[]) {
      const there = await stored(uid);
      for (const { db, lists, items } of those) {
        const here = { lists: await lists(), items: await items() };
        expect(there.lists).toMatchObject(here.lists.map((list) => ({ ...list, show_status: Number(list.show_status) })));
        expect(there.items).toMatchObject(here.items);
        expect(there.lists).toHaveLength(here.lists.length);
        expect(there.items).toHaveLength(here.items.length);
        for (const list of there.lists) {
          expect(list.item_count).toBe(here.items.filter((item) => item.list_id === list.id).length);
        }
        expect(await db.events.pendingEvents()).toEqual([]);
        expect(await db.events.deadLetters()).toEqual([]);
      }
    },
    async befriend(a: Phone, b: Phone) {
      const { code } = await a.call<{ code: string }>("/v1/friends/invites", { method: "POST" });
      await b.call(`/v1/friends/invites/${code}/accept`, { method: "POST" });
    },
    async close() {
      for (const opened of phones) await opened.close();
      await server.close();
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
export type SyncedPhone = Awaited<ReturnType<World["phone"]>>;
