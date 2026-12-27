import { createPolicyTestApp, type PolicyTestApp } from "jazz-tools/testing";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import { app } from "../jazz/jazz.generated";
import permissions from "../jazz/jazz.permissions.json" with { type: "json" };

/** Who may read and write what, checked by a real Jazz server. */
let world: PolicyTestApp;
beforeAll(async () => {
  world = await createPolicyTestApp(app, permissions, expect);
});
afterAll(() => world.shutdown());

function person(name: string) {
  const account = crypto.randomUUID();
  const db = world.as({
    issuer: "https://securetoken.google.com/test",
    user_id: name,
    account_id: account,
    claims: {},
    authMode: "external",
  });
  return { account, db };
}
type Person = ReturnType<typeof person>;

const saved = { tier: "global" } as const;
const now = new Date();

async function createList({ db }: Person, visibility: "private" | "public" = "private") {
  const list = await db
    .insert(app.watchlists, { key: "a", name: "List", visibility, created_at: now })
    .wait(saved);
  await db.insert(app.watchlist_items, itemIn(list.id, 1)).wait(saved);
  return list.id;
}
const itemIn = (list_id: string, tmdb_id: number) =>
  ({ list_id, tmdb_id, media_type: "movie", title: `Film ${tmdb_id}`, added_at: now }) as const;

async function visible({ db }: Person, list: string) {
  const lists = await db.all(app.watchlists.where({ id: list }));
  const items = await db.all(app.watchlist_items.where({ list_id: list }));
  return [lists.length, items.length];
}

it("keeps private lists and what was watched to their owner", async () => {
  const [ann, bob] = [person("ann"), person("bob")];
  const list = await createList(ann);
  const season = {
    show_id: 1,
    season: 1,
    episodes: [1],
    watched_at: [now],
    trakt_sent: [],
    trakt_seen: [],
    trakt_removed: [],
  };
  const watched = await ann.db.insert(app.watched_seasons, season).wait(saved);
  const movie = await ann.db
    .insert(app.watched_movies, { tmdb_id: 1, watched_at: now })
    .wait(saved);
  const muted = await ann.db
    .insert(app.muted_titles, { tmdb_id: 1, media_type: "tv", muted_at: now })
    .wait(saved);

  const settings = await ann.db.insert(app.settings, { region: "KE", changed_at: now }).wait(saved);

  expect(await visible(ann, list)).toEqual([1, 1]);
  expect(await visible(bob, list)).toEqual([0, 0]);
  for (const table of [app.watched_seasons, app.watched_movies, app.muted_titles, app.settings]) {
    expect(await bob.db.all(table as typeof app.watched_movies)).toEqual([]);
  }
  await bob.db.expectDenied((db) => db.update(app.watchlists, list, { name: "Mine now" }));
  await bob.db.expectDenied((db) => db.insert(app.watchlist_items, itemIn(list, 2)));
  await bob.db.expectDenied((db) => db.update(app.watched_seasons, watched.id, { episodes: [] }));
  await bob.db.expectDenied((db) => db.delete(app.watched_seasons, watched.id));
  await bob.db.expectDenied((db) => db.delete(app.watched_movies, movie.id));
  await bob.db.expectDenied((db) => db.update(app.settings, settings.id, { region: "GB" }));
  await bob.db.expectDenied((db) => db.update(app.muted_titles, muted.id, { media_type: "movie" }));
});

it("lets everyone read a public list, and nobody else write it", async () => {
  const [ann, bob] = [person("ann2"), person("bob2")];
  const list = await createList(ann, "public");
  expect(await visible(bob, list)).toEqual([1, 1]);
  await bob.db.expectDenied((db) => db.insert(app.watchlist_items, itemIn(list, 2)));
  await bob.db.expectDenied((db) => db.update(app.watchlists, list, { visibility: "private" }));
});

it("lets viewers read and editors change titles, but only the owner invite", async () => {
  const [ann, editor, viewer, other] = [person("ann3"), person("ed"), person("vi"), person("ot")];
  const list = await createList(ann);
  await editor.db.expectDenied((db) =>
    db.insert(app.list_members, { list_id: list, account: editor.account, role: "editor" }),
  );
  const invite = (who: Person, role: "editor" | "viewer") =>
    ann.db.insert(app.list_members, { list_id: list, account: who.account, role }).wait(saved);
  const asEditor = await invite(editor, "editor");
  const asViewer = await invite(viewer, "viewer");

  for (const member of [editor, viewer]) expect(await visible(member, list)).toEqual([1, 1]);
  expect(await visible(other, list)).toEqual([0, 0]);

  await editor.db.insert(app.watchlist_items, itemIn(list, 2)).wait(saved);
  await viewer.db.expectDenied((db) => db.insert(app.watchlist_items, itemIn(list, 3)));
  await viewer.db.expectDenied((db) =>
    db.update(app.list_members, asViewer.id, { role: "editor" }),
  );
  await editor.db.expectDenied((db) => db.update(app.watchlists, list, { visibility: "public" }));
  await editor.db.expectDenied((db) =>
    db.insert(app.list_members, { list_id: list, account: other.account, role: "viewer" }),
  );

  // An editor takes a title out that the owner put in; a viewer can't.
  const [title] = await ann.db.all(app.watchlist_items.where({ list_id: list, tmdb_id: 1 }));
  await viewer.db.expectDenied((db) => db.delete(app.watchlist_items, title!.id));
  await editor.db.delete(app.watchlist_items, title!.id).wait(saved);

  // The owner removes someone, and someone leaves.
  await ann.db.delete(app.list_members, asViewer.id).wait(saved);
  await editor.db.delete(app.list_members, asEditor.id).wait(saved);
  await editor.db.expectDenied((db) => db.insert(app.watchlist_items, itemIn(list, 4)));
  expect(await visible(ann, list)).toEqual([1, 1]);
});
