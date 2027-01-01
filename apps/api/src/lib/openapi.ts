import type { ValidationTargets } from "hono";
import { resolver, validator } from "hono-openapi";
import type { z } from "zod";
import { apiErrorBody } from "../schemas/responses";
import { badRequest } from "./errors";

const errorContent = { "application/json": { schema: resolver(apiErrorBody) } };

/** Error responses every `/v1` route can return. */
export const commonErrorResponses = {
  400: { description: "Invalid request", content: errorContent },
  401: { description: "Bad or expired Firebase ID token", content: errorContent },
  429: { description: "Rate limited; see Retry-After", content: errorContent },
  502: { description: "TMDB failed", content: errorContent },
} as const;

export const notFoundResponse = { description: "No such movie or tv show", content: errorContent };

export const noContent = { 204: { description: "Done" } } as const;

/** `200 application/json` documented with `schema`. */
export const jsonOk = (schema: z.ZodType, description = "OK") => ({
  200: { description, content: { "application/json": { schema: resolver(schema) } } },
});

/**
 * hono-openapi `validator` that fails with our usual `ApiErrorBody` 400
 * (thrown, so `onError` formats it) instead of the library's default body.
 */
export const validate = <T extends keyof ValidationTargets, S extends z.ZodType>(
  target: T,
  schema: S,
) =>
  validator(
    target,
    schema,
    (result) => {
      if (!result.success) throw badRequest(result.error[0]?.message ?? "Invalid request");
    },
    { validationErrorResponse: commonErrorResponses[400] },
  );
