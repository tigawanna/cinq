# Shared lists prototype

Shows that friends' lists, activity and community lists (Sheet frames 05–23) can work with
`event-sourced-collection` on the phone and Cloudflare D1 behind the existing Worker.

It uses the published library, real SQLite files as phones, and a real local D1. It is not part of
the pnpm workspace and nothing is deployed.

```bash
pnpm install --ignore-workspace
pnpm test
```

## Where each thing lives

| Where | What | Offline |
| --- | --- | --- |
| **Phone only** (`cinq.sqlite`, as today) | Private lists, your watch history, pins, view settings | Everything |
| **Copied to members' phones** (`cinq-shared-{uid}.sqlite` ↔ D1) | Lists you share with people: titles, members, everyone's watches, ratings and emojis. Also your Activity inbox, votes and follows | Read and edit; syncs later |
| **Network only** (D1, cached by React Query) | Browsing community lists, their titles and rankings, public lists, finding people | Only what you opened recently |
| **Online actions** (D1) | Invite, join, leave, change a role, create a community list, add a title to one | No |

Sharing a list moves it from the first file to the second. Two files, because a synced database
sends everything in it: this way a private list can't leave the phone by mistake.

## Who may write each row

Rows are designed so two people almost never edit the same one. The library's "last write wins"
is then harmless.

| Collection | Key | Written by |
| --- | --- | --- |
| `lists` | `list` | Owner |
| `members` | `list/uid` | Server |
| `items` | `list/movie:1` | Owner and editors; add or remove only |
| `marks` | `list/movie:1/uid` | That person: watched, rating, emojis, watched with |
| `notices` | id | Server; you change `status` |
| `votes` | `uid/list/movie:1` | You |
| `follows` | `uid/list` | You |

## How the server works

- **`rows`** holds the current version of everything that is copied to phones.
- **`feed`** says which rows each person should have, and when each last changed. A pull is
  "my feed after N".

This differs from the single shared event log in the library's docs, for three reasons:

1. **Joining late.** The phone keeps one cursor. A list you join today was written before that
   cursor, so a shared log would skip it. Joining puts the whole list in your feed at new positions.
2. **Being removed.** The same step sends deletes, so the list disappears from that phone.
3. **Refused edits.** The library parks a refused edit but leaves it on screen. The server sends its
   own version of the row again, and the next pull puts the phone right.

A feed has one line per person and row, so it doesn't grow with edits and needs no compaction.

## Measured cost

One person rates a title (`rows_written` as reported by D1):

| Members | Rows written | Such actions per day on the free plan (100,000 rows) |
| --- | --- | --- |
| 2 | 8 | 12,500 |
| 5 | 14 | 7,100 |
| 10 | 24 | 4,100 |
| 25 | 54 | 1,800 |

A sync with nothing new reads 1 row and writes none. Cost grows with members, so shared lists
need a cap (50, say). Community lists are never copied to followers, so they need none.

## Not covered

- Tested with Node SQLite, not Expo SQLite on a phone.
- `authenticate` is a test header. The real API already verifies Firebase tokens.
- No live updates or push notifications: phones see changes when they sync.
- Not built: deleting a shared list, visibility and link access, turning a shared list into a
  community list, nudges, friends and usernames, "seen by people you follow", trending by week,
  copying a removed list back to private.
- When someone leaves, their ratings stay in the list. That is a product choice to confirm.
