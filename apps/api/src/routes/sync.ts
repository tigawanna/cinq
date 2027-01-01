import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import type { AppEnv } from "../lib/env";
import { ApiError } from "../lib/errors";
import { commonErrorResponses, jsonOk, validate } from "../lib/openapi";
import { pull } from "../lists/pull";
import { push } from "../lists/push";
import { access, neverCached, signedIn } from "../middleware/signed-in";
import { MAX_PUSH_EVENTS, pullQuery, pushBody } from "../schemas/lists";
import { pullResponse, pushResponse } from "../schemas/responses";

/** Someone's own lists, between their phones. */
export const syncRoutes = new Hono<AppEnv>()
  .use(neverCached, signedIn)
  .get(
    "/",
    describeRoute({
      tags: ["sync"],
      summary: "Changes to your lists since a position",
      responses: { ...jsonOk(pullResponse), ...commonErrorResponses },
    }),
    validate("query", pullQuery),
    async (c) => {
      const { user, db } = access(c);
      return c.json(await pull(db, user.uid, c.req.valid("query")));
    },
  )
  .post(
    "/",
    describeRoute({
      tags: ["sync"],
      summary: "Send what changed on this phone",
      description: `At most ${MAX_PUSH_EVENTS} changes. Each gets its own answer, and sending one twice does nothing.`,
      responses: { ...jsonOk(pushResponse), ...commonErrorResponses },
    }),
    validate("json", pushBody),
    async (c) => {
      const { user, db } = access(c);
      const events = c.req.valid("json");
      if (events.length > MAX_PUSH_EVENTS) {
        throw new ApiError(413, "too_large", `At most ${MAX_PUSH_EVENTS} changes at once`);
      }
      return c.json(await push(db, user, events));
    },
  );
