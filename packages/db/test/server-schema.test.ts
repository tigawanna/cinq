import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { expect, it } from "vite-plus/test";
import * as server from "../src/server";

const folder = new URL("../../../apps/api/migrations/", import.meta.url);

it("describes the tables that the D1 migrations create", () => {
  const database = new DatabaseSync(":memory:");
  for (const file of readdirSync(folder).sort()) {
    database.exec(readFileSync(new URL(file, folder), "utf8"));
  }
  const created = database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
    .all()
    .map(({ name }) => name as string);
  const tables = Object.values(server).filter((value) => value instanceof SQLiteTable);
  expect(tables.map((table) => getTableConfig(table).name).sort()).toEqual(created);

  for (const table of tables) {
    const config = getTableConfig(table);
    const composite = config.primaryKeys.flatMap(({ columns }) => columns.map(({ name }) => name));
    const described = config.columns.map((column) => ({
      name: column.name,
      type: column.getSQLType().toUpperCase(),
      isRequired: column.notNull,
      isKey: column.primary || composite.includes(column.name),
    }));
    const actual = database
      .prepare('SELECT name, type, "notnull", pk FROM pragma_table_info(?)')
      .all(config.name)
      .map(({ name, type, notnull, pk }) => ({
        name,
        type,
        isRequired: notnull === 1 || pk !== 0,
        isKey: pk !== 0,
      }));
    expect(described, config.name).toEqual(actual);
    const indexes = database
      .prepare("SELECT name FROM pragma_index_list(?) WHERE origin = 'c' ORDER BY name")
      .all(config.name)
      .map(({ name }) => name);
    expect(config.indexes.map((index) => index.config.name).sort()).toEqual(indexes);
  }
});
