import { app } from "@cinq/db/jazz";
import { Hono } from "hono";
import type { Jazz } from "jazz-tools/backend";
import { ApiError } from "../lib/errors";
import { onError } from "../middleware/errors";

/** Removes everything someone has, with its history. It can't be brought back. */
async function eraseAccount(jazz: Jazz, account: string) {
  const client = await jazz.createClient();
  try {
    const { db } = client;
    const mine = { "$createdBy.account": account } as const;
    const lists = await db.all(
      app.watchlists.where(mine).include({ items: app.watchlist_items, members: app.list_members }),
    );
    const memberships = await db.all(app.list_members.where({ account }));

    const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);
    await jazz.eraseRows(app.watchlist_items, ids(lists.flatMap((list) => list.items)));
    await jazz.eraseRows(
      app.list_members,
      ids([...lists.flatMap((list) => list.members), ...memberships]),
    );
    await jazz.eraseRows(app.watched_episodes, ids(await db.all(app.watched_episodes.where(mine))));
    await jazz.eraseRows(app.watched_movies, ids(await db.all(app.watched_movies.where(mine))));
    await jazz.eraseRows(app.muted_titles, ids(await db.all(app.muted_titles.where(mine))));
    // `eraseRows` refuses tables that a migration added. These two have no history, so emptying a
    // row before deleting it leaves nothing.
    for (const { id } of await db.all(app.settings.where(mine))) {
      const empty = {
        phone: null,
        appearance: "system",
        dynamic_color: true,
        accent: "",
        region: null,
        share_text: null,
      } as const;
      await db
        .update(app.settings, id, { ...empty, changed_at: new Date(0) })
        .wait({ tier: "global" });
      await db.delete(app.settings, id).wait({ tier: "global" });
    }
    for (const { id } of await db.all(app.watched_seasons.where(mine))) {
      const empty = {
        show_id: 0,
        season: 0,
        episodes: [],
        watched_at: [],
        trakt_sent: [],
        trakt_seen: [],
        trakt_removed: [],
      };
      await db.update(app.watched_seasons, id, empty).wait({ tier: "global" });
      await db.delete(app.watched_seasons, id).wait({ tier: "global" });
    }
    await jazz.eraseRows(app.catalogue_titles, ids(await db.all(app.catalogue_titles.where(mine))));
    await jazz.eraseRows(
      app.catalogue_seasons,
      ids(await db.all(app.catalogue_seasons.where(mine))),
    );
    // Last, so that it can be tried again when something above failed.
    await jazz.eraseRows(app.watchlists, ids(lists));
  } finally {
    await client.close();
  }
}

/** Needs Jazz, so it is not part of the app in `index.ts`. */
export const accountRoutes = (jazz: Jazz) =>
  new Hono()
    .delete("/v1/account", async (c) => {
      const session = await jazz.sessionFor(c.req.raw);
      if (!session) throw new ApiError(401, "unauthorized", "Sign in first");
      // Null: they never opened Cinq while signed in, so there is nothing.
      if (session.user) await eraseAccount(jazz, session.user);
      // Their other phones are signed out when their token expires, within an hour: the app deletes
      // the Firebase user after this. `jazz.revokeUser` doesn't work in a Worker.
      return c.json({ ok: true });
    })
    .onError(onError as never);
