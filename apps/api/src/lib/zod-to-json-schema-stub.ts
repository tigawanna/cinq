// Aliased in wrangler.jsonc. @standard-community/standard-json (via hono-openapi)
// lazily imports `zod-to-json-schema`, an optional peer only used for zod v3
// schemas. We are on zod v4 (native toJSONSchema), so that path never runs, but
// esbuild still has to resolve the import. This empty module satisfies it.
export {};
