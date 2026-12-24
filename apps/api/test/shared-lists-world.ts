import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import * as phoneTables from "@cinq/db/phone/shared-lists";
import migrations from "@cinq/db/phone/shared-lists/migrations";
import { eq, getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import {
  createSyncDatabase,
  openEventLog,
  type EventLog,
  type OutboundEvent,
  type PullResponse,
  type PushResponse,
  type SqlRow,
} from "event-sourced-sqlite";
import { syncedTables } from "event-sourced-sqlite/drizzle";
import { createLocalDatabase } from "../scripts/local-database";
import app from "../src/index";
import type { Bindings, SqlDatabaseLike } from "../src/lib/env";
import { setFirebaseKeySource } from "../src/middleware/auth";
import { makeEnv, makeSigner, signToken, type Signer } from "./helpers";

type Collection = keyof typeof phoneTables;
type Row = Record<string, unknown>;
type Edit =
  | { type: "insert"; collectionId: Collection; row: object }
  | { type: "update"; collectionId: Collection; key: string; patch: object }
  | { type: "delete"; collectionId: Collection; key: string };

const keyOf = (collection: Collection) =>
  collection === "lists" ? phoneTables.lists.id : phoneTables[collection].key;

/** Writes through Drizzle, as the app does. */
function createEditor(file: DatabaseSync, events: EventLog) {
  const db = drizzle(async (sql, params, method) => {
    const statement = file.prepare(sql);
    statement.setReturnArrays(true);
    const rows = statement.all(...(params as SQLInputValue[])) as unknown as unknown[][];
    return { rows: method === "get" ? (rows[0] as unknown[]) : rows };
  });
  const apply = (edit: Edit) => {
    const table = phoneTables[edit.collectionId];
    if (edit.type === "insert")
      return db
        .insert(table)
        .values(edit.row as never)
        .run();
    const isRow = eq(keyOf(edit.collectionId), edit.key);
    if (edit.type === "update") return db.update(table).set(edit.patch).where(isRow).run();
    return db.delete(table).where(isRow).run();
  };
  const mutate = (edits: Edit[]) =>
    events.transaction(async () => {
      for (const edit of edits) await apply(edit);
    });
  return {
    mutate,
    insert: (collectionId: Collection, rows: object | object[]) =>
      mutate([rows].flat().map((row) => ({ type: "insert", collectionId, row }))),
    update: (collectionId: Collection, key: string, patch: object) =>
      mutate([{ type: "update", collectionId, key, patch }]),
    delete: (collectionId: Collection, key: string) =>
      mutate([{ type: "delete", collectionId, key }]),
    get: async (collectionId: Collection, key: string): Promise<Row | undefined> =>
      (
        await db
          .select()
          .from(phoneTables[collectionId])
          .where(eq(keyOf(collectionId), key))
      )[0],
    inList: async (collectionId: Collection, listId: string): Promise<Row[]> => {
      const table = phoneTables[collectionId];
      const { list_id } = getTableColumns(table) as { list_id?: typeof phoneTables.items.list_id };
      return db
        .select()
        .from(table)
        .where(eq(list_id ?? phoneTables.lists.id, listId))
        .orderBy(keyOf(collectionId));
    },
    pendingEvents: events.pendingEvents,
    deadLetters: events.deadLetters,
  };
}

/** The real app on a real local D1, and phones with the real engine on real files. */
export async function createWorld() {
  const dir = await mkdtemp(join(tmpdir(), "cinq-shared-"));
  const { database, dispose } = await createLocalDatabase();

  /** Counts D1 calls, and can run something between a check and its write. */
  const d1 = { calls: 0, beforeWrite: null as (() => Promise<unknown>) | null };
  const DB: SqlDatabaseLike = {
    prepare: (sql) => database.prepare(sql),
    batch: async <T>(statements: Parameters<SqlDatabaseLike["batch"]>[0]) => {
      d1.calls += 1;
      const hook = d1.beforeWrite;
      if (hook && statements.length > 3) {
        d1.beforeWrite = null;
        await hook();
      }
      return database.batch<T>(statements as D1PreparedStatement[]);
    },
  };
  const signer: Signer = await makeSigner();
  setFirebaseKeySource(signer.publicKey);
  const env: Bindings = makeEnv({ DB });
  const phones: { close: () => Promise<void> }[] = [];

  async function phone(uid: string, name: string = uid) {
    const network = { online: true, loseNextAnswer: false };
    const token = await signToken(signer, { sub: uid, name });

    async function request(path: string, method = "GET", body?: unknown) {
      if (!network.online) throw new TypeError("Network request failed");
      return app.request(
        path,
        {
          method,
          headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        },
        env,
      );
    }
    async function json<T>(response: Response): Promise<T> {
      if (response.ok) return (await response.json()) as T;
      const error = new Error(await response.text());
      // Any other status would count as an attempt, see PLAN.md step 3.
      throw response.status === 413 ? Object.assign(error, { status: 413 }) : error;
    }

    const file = new DatabaseSync(join(dir, `${phones.length}.sqlite`));
    const connection = {
      execute: (sql: string, params: readonly unknown[]) =>
        file.prepare(sql).all(...(params as SQLInputValue[])) as SqlRow[],
    };
    const events = await openEventLog({
      db: createSyncDatabase({
        app: connection,
        engine: { ...connection, close: () => file.close() },
      }),
      migrate: {
        version: migrations.journal.entries.at(-1)!.tag,
        run: () => Object.values(migrations.migrations).forEach((sql) => file.exec(sql)),
      },
      tables: syncedTables({ ...phoneTables }),
      pushBatchSize: 10,
      retry: { baseDelayMs: 0, maxDelayMs: 0 },
      sync: {
        push: async (outbound: readonly OutboundEvent[]) => {
          const answer = await json<PushResponse>(await request("/v1/sync", "POST", outbound));
          if (network.loseNextAnswer) {
            network.loseNextAnswer = false;
            throw new TypeError("Network request failed");
          }
          return answer;
        },
        pull: async (since) => json<PullResponse>(await request(`/v1/sync?since=${since}`)),
      },
    });
    phones.push(events);
    const engine = createEditor(file, events);

    return {
      uid,
      network,
      engine,
      request,
      sync: () => events.sync(),
      /** An online action that must work. */
      call: async <T>(path: string, method?: string) => {
        const response = await request(path, method);
        return response.status === 204 ? (undefined as T) : json<T>(response);
      },
      rows: async <T>(collection: Collection, listId: string) =>
        (await engine.inList(collection, listId)) as T[],
    };
  }

  return {
    phone,
    env,
    d1,
    database,
    close: async () => {
      setFirebaseKeySource(null);
      for (const { close } of phones) await close();
      await dispose();
      await rm(dir, { recursive: true });
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
export type Phone = Awaited<ReturnType<World["phone"]>>;
