import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { createAccount, deleteAccount } from "../friends/friends";
import type { AppEnv } from "../lib/env";
import { commonErrorResponses, noContent } from "../lib/openapi";
import { access, neverCached, signedIn } from "../middleware/signed-in";

export const accountRoutes = new Hono<AppEnv>()
  .use(neverCached, signedIn)
  .put(
    "/",
    describeRoute({
      tags: ["account"],
      summary: "Make sure that we know you",
      description:
        "An account starts by itself with the first change a phone sends. Lists of another account only move to one that is there already, so the app asks for it first.",
      responses: { ...noContent, ...commonErrorResponses },
    }),
    async (c) => {
      const { user, db } = access(c);
      await createAccount(db, user);
      return c.body(null, 204);
    },
  )
  .delete(
    "/",
    describeRoute({
      tags: ["account"],
      summary: "Delete everything we have of you",
      description: "It can't be brought back. The app deletes the Firebase user after this.",
      responses: { ...noContent, ...commonErrorResponses },
    }),
    async (c) => {
      const { user, db } = access(c);
      await deleteAccount(db, user);
      return c.body(null, 204);
    },
  );
