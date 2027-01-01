import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import type { AppEnv } from "../lib/env";
import { commonErrorResponses, jsonOk, noContent, validate } from "../lib/openapi";
import { markList, readFriendLists, readList } from "../lists/read";
import { access, database, neverCached, signedIn } from "../middleware/signed-in";
import { friendListsQuery, listParam, markBody, readListQuery } from "../schemas/lists";
import { friendListsResponse, readListResponse } from "../schemas/responses";

/** Lists of other people. Nobody but the owner can change one, and the owner does that through `/v1/sync`. */
export const listRoutes = new Hono<AppEnv>()
  .use(neverCached)
  .get(
    "/friends",
    describeRoute({
      tags: ["lists"],
      summary: "Your friends' lists, with how much is new in each",
      responses: { ...jsonOk(friendListsResponse), ...commonErrorResponses },
    }),
    signedIn,
    validate("query", friendListsQuery),
    async (c) => {
      const { user, db } = access(c);
      return c.json(await readFriendLists(db, user, c.req.valid("query")));
    },
  )
  .get(
    "/:uid/:listId",
    describeRoute({
      tags: ["lists"],
      summary: "One list, or what changed in it",
      description: "A public list needs no account. One that you may not see is a 404.",
      responses: { ...jsonOk(readListResponse), ...commonErrorResponses },
    }),
    validate("param", listParam),
    validate("query", readListQuery),
    async (c) => {
      const { uid, listId } = c.req.valid("param");
      return c.json(
        await readList(database(c), c.var.user, { ownerUid: uid, listId }, c.req.valid("query")),
      );
    },
  )
  .put(
    "/:uid/:listId/read",
    describeRoute({
      tags: ["lists"],
      summary: "Remember how far you read a list, or pin it",
      responses: { ...noContent, ...commonErrorResponses },
    }),
    signedIn,
    validate("param", listParam),
    validate("json", markBody),
    async (c) => {
      const { user, db } = access(c);
      const { uid, listId } = c.req.valid("param");
      await markList(db, user, { ownerUid: uid, listId }, c.req.valid("json"));
      return c.body(null, 204);
    },
  );
