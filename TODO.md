# TODO

Status: `now` = being built, `next` = up after current work, `future` = agreed direction, not scheduled.

## Watchlists (replaces the single Collection)

Today there is one watchlist, stored only on the device (SQLite, event-sourced; see
`apps/mobile/src/data-access-layer/event-sourced`). No account, no Firestore. Moving to another
phone is export/import of a file in Settings.
The direction is many named watchlists that can be shared. We start small and grow in phases;
each phase should ship on its own and not need the next one.

### Phase 1 — Multiple private watchlists · `next`

- [ ] A user can create, rename and delete watchlists (name, optional emoji/cover).
- [x] Saved titles live in a default list (`list_id: "watchlist"`), so named lists need no migration.
- [ ] Poster bookmark button on Discover / search / detail:
  - filled = title is in at least one of your lists
  - outlined = not in any list; tap opens the quick-add popover
- [ ] Quick-add popover: your 5 most recently _added-to_ lists (track `last_added_at` per list),
      tick to add/remove, "New watchlist" at the bottom, "All lists" if you have more than 5.
- [ ] Watchlist tab becomes the Watchlists hub (list of lists → list detail grid).

### Phase 2 — Public / private · `future`

- [ ] `visibility: "private" | "public"` per list; private by default.
- [ ] Public lists are readable by anyone with the link (needs a server, not decided; share link / deep link).
- [ ] Visibility toggle and share action on the list detail screen.

### Phase 3 — Shared lists with friends · `future`

- [ ] Invite a friend as a collaborator (`editor`) or `viewer`.
- [ ] Items record `added_by` so the list shows who added what.
- [ ] Needs a friends / user lookup model first (search by handle, invite link).

### Phase 4 — Community lists · `future`

- [ ] Anyone can contribute to a community list (e.g. "Best Kenyan films").
- [ ] Moderation: owner/moderators can remove items and contributors; report abuse.
- [ ] Optional voting / ranking of items within the list.
- [ ] Discover surface for popular community lists.

### Data model sketch (Firestore, superseded)

Written before the app went local-first. Kept for the fields that sharing will need; where
shared lists live (phases 2-4) is open.

```
lists/{listId}
  name, emoji?, owner_uid
  kind: "personal" | "community"
  visibility: "private" | "public"        # phase 2
  members: { [uid]: "owner" | "editor" | "viewer" }   # phase 3
  item_count, last_added_at, created_at, updated_at
  preview_posters: string[]              # first 3–4 poster paths for list cards

lists/{listId}/items/{media_type}:{id}
  id, media_type, title, poster_path, backdrop_path, release_date, vote_average
  added_by, added_at

users/{uid}/memberships/{listId}         # lets "my lists" and quick-add query fast
  role, last_added_at
```
