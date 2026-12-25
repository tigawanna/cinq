import { app } from "@cinq/db/jazz";
import permissions from "@cinq/db/jazz/permissions" with { type: "json" };
import { createJazz, type CreateJazzOptions, type Jazz } from "jazz-tools/backend";
import { ApiError } from "./lib/errors";
import { readUser } from "./middleware/auth";

interface CinqJazzOptions {
  store: CreateJazzOptions["store"];
  firebaseProjectId: string | undefined;
}

/** Everyone's lists. Firebase says who someone is, and the rules in the schema what they may do. */
export function createCinqJazz({ store, firebaseProjectId }: CinqJazzOptions): Jazz {
  return createJazz({
    app,
    permissions,
    store,
    authenticate: async (request) => {
      try {
        const user = await readUser(request, firebaseProjectId);
        // No email: everyone who can read a row can see who wrote it, by this id.
        return user && { userId: user.uid, expiresAt: user.expiresAt };
      } catch (error) {
        // An expired token is "nobody". Anything else throws, so that the phone tries again.
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    // The inspector reads everyone's rows.
    inspect: () => null,
  });
}
