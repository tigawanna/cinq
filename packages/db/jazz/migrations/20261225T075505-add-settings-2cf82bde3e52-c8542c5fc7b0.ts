import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  createTables: {
    settings: true,
  },
  fromHash: "2cf82bde3e52",
  toHash: "c8542c5fc7b0",
  from: {},
  to: {
    settings: s.table(
      {
        phone: s.string().optional(),
        appearance: s.enum("system", "light", "dark").default("system"),
        dynamic_color: s.boolean().default(true),
        accent: s.string().default("cinq"),
        region: s.string().optional(),
        changed_at: s.timestamp(),
      },
      {},
    ),
  },
});
