import { setJsonSchemaValidator as setInBackend } from "jazz-wasm/backend";
// The build that the Durable Object runs. It has no types.
// @ts-expect-error -- see above
import { setJsonSchemaValidator as setInCore } from "jazz-wasm/durable-object/pkg/jazz_wasm_do.js";
import { z } from "zod";

/** Takes a JSON Schema, and returns a check that says what is wrong with a value, if anything. */
function compile(schemaText: string) {
  const schema = z.fromJSONSchema(JSON.parse(schemaText));
  return (valueText: string) => {
    const result = schema.safeParse(JSON.parse(valueText));
    return result.success ? undefined : z.prettifyError(result.error);
  };
}

/**
 * Lets Jazz check JSON columns, such as `episodes`. Its Workers build comes without a validator and
 * refuses every schema that has such a column. Jazz itself only installs one in browsers.
 */
export function installJsonColumns() {
  setInBackend(compile);
  (setInCore as typeof setInBackend)(compile);
}
