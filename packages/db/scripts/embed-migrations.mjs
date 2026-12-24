// Turns the SQL files of drizzle-kit into TypeScript, so that the phone app needs no
// Babel or Metro plugin to import them.
import { readFileSync, writeFileSync } from "node:fs";

for (const name of ["private-lists", "shared-lists"]) {
  const folder = new URL(`../migrations/${name}/`, import.meta.url);
  const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", folder), "utf8"));
  const migrations = Object.fromEntries(
    journal.entries.map(({ idx, tag }) => [
      `m${String(idx).padStart(4, "0")}`,
      readFileSync(new URL(`${tag}.sql`, folder), "utf8"),
    ]),
  );
  writeFileSync(
    new URL(`../src/phone/${name}.migrations.ts`, import.meta.url),
    `// Made by \`pnpm db:generate\`. Do not edit.\nexport default ${JSON.stringify({ journal, migrations }, null, 2)};\n`,
  );
}
