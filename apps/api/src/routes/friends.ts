import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  acceptInvite,
  createInvite,
  readFriends,
  readInvite,
  removeFriend,
} from "../friends/friends";
import type { AppEnv } from "../lib/env";
import { commonErrorResponses, jsonOk, noContent, validate } from "../lib/openapi";
import { access, neverCached, signedIn } from "../middleware/signed-in";
import { friendParam, inviteParam } from "../schemas/lists";
import { friend, friendInvite, friendsResponse } from "../schemas/responses";

export const friendRoutes = new Hono<AppEnv>()
  .use(neverCached, signedIn)
  .get(
    "/",
    describeRoute({
      tags: ["friends"],
      summary: "Your friends",
      responses: { ...jsonOk(friendsResponse), ...commonErrorResponses },
    }),
    async (c) => {
      const { user, db } = access(c);
      return c.json({ friends: await readFriends(db, user) });
    },
  )
  .post(
    "/invites",
    describeRoute({
      tags: ["friends"],
      summary: "Make an invite for one person",
      responses: { ...jsonOk(friendInvite), ...commonErrorResponses },
    }),
    async (c) => {
      const { user, db } = access(c);
      return c.json(await createInvite(db, user));
    },
  )
  .get(
    "/invites/:code",
    describeRoute({
      tags: ["friends"],
      summary: "Who an invite is from",
      responses: { ...jsonOk(friend), ...commonErrorResponses },
    }),
    validate("param", inviteParam),
    async (c) => c.json(await readInvite(access(c).db, c.req.valid("param").code)),
  )
  .post(
    "/invites/:code/accept",
    describeRoute({
      tags: ["friends"],
      summary: "Become friends",
      responses: { ...jsonOk(friend), ...commonErrorResponses },
    }),
    validate("param", inviteParam),
    async (c) => {
      const { user, db } = access(c);
      return c.json(await acceptInvite(db, user, c.req.valid("param").code));
    },
  )
  .delete(
    "/:uid",
    describeRoute({
      tags: ["friends"],
      summary: "Stop being friends, for both of you",
      responses: { ...noContent, ...commonErrorResponses },
    }),
    validate("param", friendParam),
    async (c) => {
      const { user, db } = access(c);
      await removeFriend(db, user, c.req.valid("param").uid);
      return c.body(null, 204);
    },
  );
