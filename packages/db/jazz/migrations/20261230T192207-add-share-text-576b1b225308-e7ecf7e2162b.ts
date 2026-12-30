import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    settings: {
      share_text: m.add.string({ default: null }),
    },
  },
  fromHash: "576b1b225308",
  toHash: "e7ecf7e2162b",
  from: {
    settings: s
      .table(
        {
          phone: s.string().optional(),
          appearance: s.enum("system", "light", "dark").default("system"),
          dynamic_color: s.boolean().default(true),
          accent: s.string().default("cinq"),
          region: s.string().optional(),
          changed_at: s.timestamp(),
        },
        {},
      )
      .history("latest"),
  },
  to: {
    settings: s
      .table(
        {
          phone: s.string().optional(),
          appearance: s.enum("system", "light", "dark").default("system"),
          dynamic_color: s.boolean().default(true),
          accent: s.string().default("cinq"),
          region: s.string().optional(),
          share_text: s.string().optional(),
          changed_at: s.timestamp(),
        },
        {},
      )
      .history("latest"),
  },
});
