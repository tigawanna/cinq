import { type Context, Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { createMiddleware } from "hono/factory";
import type { InvitePreviewResponse, InviteResponse, JoinResponse } from "../contract";
import type { AppEnv, AuthUser, SqlDatabaseLike } from "../lib/env";
import { ApiError } from "../lib/errors";
import { commonErrorResponses, jsonOk, validate } from "../lib/openapi";
import {
  invitePreviewResponse,
  inviteResponse,
  joinResponse,
  pullResponse,
  pushResponse,
} from "../schemas/responses";
import {
  inviteParam,
  listParam,
  MAX_PUSH_EVENTS,
  MAX_PUSH_TRANSACTIONS,
  memberParam,
  pullQuery,
  pushBody,
} from "../schemas/shared-lists";
import {
  createInvite,
  deleteList,
  joinList,
  previewInvite,
  removeMember,
} from "../shared-lists/membership";
import { pull } from "../shared-lists/pull";
import { groupByTransaction, push } from "../shared-lists/push";

/** Shared lists are private to their members, so every route needs a person and the database. */
function access(c: Context<AppEnv>): { user: AuthUser; db: SqlDatabaseLike } {
  const { user } = c.var;
  if (!user) throw new ApiError(401, "unauthorized", "Sign in to use shared lists");
  if (!c.env.DB) {
    throw new ApiError(503, "sharing_unavailable", "Shared lists are not set up on the server");
  }
  return { user, db: c.env.DB };
}

/** Checked before the input, so signed-out requests always get a 401. */
const membersOnly = createMiddleware<AppEnv>(async (c, next) => {
  access(c);
  await next();
  c.header("Cache-Control", "no-store");
});

const noContent = { 204: { description: "Done" } };

export const sharedListRoutes = new Hono<AppEnv>()
  .get(
    "/sync",
    describeRoute({
      tags: ["sync"],
      summary: "Changes to your shared lists since a position",
      responses: { ...jsonOk(pullResponse), ...commonErrorResponses },
    }),
    membersOnly,
    validate("query", pullQuery),
    async (c) => {
      const { user, db } = access(c);
      return c.json(await pull(db, user.uid, c.req.valid("query").since));
    },
  )
  .post(
    "/sync",
    describeRoute({
      tags: ["sync"],
      summary: "Send edits made on this phone",
      description:
        "Events with the same `txId` are applied together or not at all. Refused edits are listed in `failed`, and the next pull brings the row back as it was.",
      responses: { ...jsonOk(pushResponse), ...commonErrorResponses },
    }),
    membersOnly,
    validate("json", pushBody),
    async (c) => {
      const { user, db } = access(c);
      const events = c.req.valid("json");
      const transactions = groupByTransaction(events);
      if (events.length > MAX_PUSH_EVENTS || transactions.length > MAX_PUSH_TRANSACTIONS) {
        throw new ApiError(413, "too_large", "Too many edits in one request");
      }
      return c.json(await push(db, user, transactions));
    },
  )
  .delete(
    "/lists/:listId",
    describeRoute({
      tags: ["sharing"],
      summary: "Delete a list for everyone (owner)",
      responses: { ...noContent, ...commonErrorResponses },
    }),
    membersOnly,
    validate("param", listParam),
    async (c) => {
      const { user, db } = access(c);
      await deleteList(db, user, c.req.valid("param").listId);
      return c.body(null, 204);
    },
  )
  .post(
    "/lists/:listId/invites",
    describeRoute({
      tags: ["sharing"],
      summary: "Create an invite code (owner)",
      description: "Works for 7 days and for several people. Removing someone cancels it.",
      responses: { ...jsonOk(inviteResponse), ...commonErrorResponses },
    }),
    membersOnly,
    validate("param", listParam),
    async (c) => {
      const { user, db } = access(c);
      const body: InviteResponse = await createInvite(db, user, c.req.valid("param").listId);
      return c.json(body);
    },
  )
  .delete(
    "/lists/:listId/members/:uid",
    describeRoute({
      tags: ["sharing"],
      summary: "Remove someone (owner), or leave",
      responses: { ...noContent, ...commonErrorResponses },
    }),
    membersOnly,
    validate("param", memberParam),
    async (c) => {
      const { user, db } = access(c);
      const { listId, uid } = c.req.valid("param");
      await removeMember(db, user, listId, uid);
      return c.body(null, 204);
    },
  )
  .get(
    "/invites/:code",
    describeRoute({
      tags: ["sharing"],
      summary: "What an invite is for",
      responses: { ...jsonOk(invitePreviewResponse), ...commonErrorResponses },
    }),
    membersOnly,
    validate("param", inviteParam),
    async (c) => {
      const { user, db } = access(c);
      const body: InvitePreviewResponse = await previewInvite(db, user, c.req.valid("param").code);
      return c.json(body);
    },
  )
  .post(
    "/invites/:code/join",
    describeRoute({
      tags: ["sharing"],
      summary: "Join a list",
      responses: { ...jsonOk(joinResponse), ...commonErrorResponses },
    }),
    membersOnly,
    validate("param", inviteParam),
    async (c) => {
      const { user, db } = access(c);
      const body: JoinResponse = await joinList(db, user, c.req.valid("param").code);
      return c.json(body);
    },
  );
