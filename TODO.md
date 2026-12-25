# TODO

Status: `now` = being built, `next` = up after current work, `future` = agreed direction, not scheduled.

The order of the work is in [PLAN.md](PLAN.md): the basics, your account, import from Trakt, ratings, then sharing.
This file keeps the details of the lists themselves. Everything about sharing below is phase 5 of the plan.

## Hardening · `future`

One round, after the first beta, where we go through every feature, test it under hard conditions and make it
sturdier. None of this blocks the beta.

- [ ] **Release alerts.** Some phones hold them back while the app is closed, so they can come hours late. What was
      tried, and the options, are in [PLAN.md](PLAN.md) under "Alerts while the app is closed". Start with asking
      to exempt Cinq from battery saving. Also try a phone that was switched off at nine.
- [ ] **Offline and slow connections:** every screen, not only the watchlist
- [ ] **Big lists:** hundreds of saved shows, on a slow phone

## Watchlists (replaces the single Collection)

Watchlists are stored on the device (in Jazz; see `apps/mobile/src/data-access-layer/library`), and in
your account if you sign in. No Firestore. Without an account, moving to another phone is export/import of a file
in Settings.
The direction is many named watchlists that can be shared. We start small and grow in phases;
each phase should ship on its own and not need the next one.

### Private lists · `now`

- [x] A user can create, rename and delete watchlists, the default one too.
- [ ] Optional emoji/cover per list.
- [x] Saved titles live in a default list (`list_id: "watchlist"`), so named lists need no migration.
- [x] Poster bookmark button on Discover / search / detail:
  - filled = title is in at least one of your lists
  - outlined = not in any list; tap opens the quick-add popover
- [x] Quick-add popover: your 5 most recently _added-to_ lists (worked out from the titles in each),
      tick to add/remove, "New watchlist" at the bottom, "All lists" if you have more than 5.
- [x] Lists tab (list of lists → list detail with search, filter and sort). Inside a list you see what to watch next.
- [ ] Select several titles to move, copy or remove (Sheet frame 17); duplicate and pin a list (09).
- [x] Mark titles as watched (Sheet frames 16 and 18): inside a list and on a title's page.

### Public / private · `future`

- [x] `visibility: "private" | "public"` per list in the Jazz schema; private by default. No screen uses it yet.
- [ ] Public lists are readable by anyone with the link (needs the Jazz server of phase 2; planned in phase 5 of PLAN.md).
- [ ] Visibility toggle and share action on the list detail screen.

### Shared lists with friends · `future`

The permissions are built, and phase 2 brings the server; invites and screens wait until after the first beta. Steps: phase 5 in [PLAN.md](PLAN.md).

- [ ] Invite a friend as a collaborator (`editor`) or `viewer`.
- [ ] Show who added what. Jazz records it (`$createdBy`).
- [ ] Invite links and codes first; finding friends by handle comes later.

### Community lists · `future`

- [ ] Anyone can contribute to a community list (e.g. "Best Kenyan films").
- [ ] Moderation: owner/moderators can remove items and contributors; report abuse.
- [ ] Optional voting / ranking of items within the list.
- [ ] Discover surface for popular community lists.

### Data model

In `packages/db/jazz/schema.ts`, with the rules about who may do what.
