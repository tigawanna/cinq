# Cinq

Cinema companion monorepo — track movies and shows, build watchlists, and share with friends.

## Stack

- **Monorepo**: pnpm workspaces + Turborepo + vite-plus (oxlint/oxfmt)
- **Web** (`apps/web`): the landing page, privacy policy, terms and data deletion page. TanStack Start, built to plain HTML
  for Firebase Hosting. Texts are in `src/content`. For Google Play, see [store/play](store/play/README.md)
- **Mobile** (`apps/mobile`): Expo, local first: everything you save is in SQLite on the phone. See its
  [library](apps/mobile/src/data-access-layer/library/README.md)
- **DB** (`packages/db`): the Jazz schema and permissions, and Drizzle schemas for the servers

## Data architecture

| Layer          | Technology                     | Purpose                                         |
| -------------- | ------------------------------ | ----------------------------------------------- |
| Live metadata  | TMDB via `/api/tmdb/*`         | Posters, ratings, discover, search              |
| Server library | Postgres + Drizzle             | Source of truth for watchlists, watched, social |
| Mobile library | SQLite                         | Lists, watched and TMDB's dates, on the phone   |
| Glue           | Manual REST (`/api/library/*`) | Pull snapshot, push rows — you extend as needed |
| Auth           | Better Auth + Postgres         | Email/password and Google OAuth                 |

## Getting started

```bash
cd cinq
pnpm install
cp apps/mobile/.env.example apps/mobile/.env
```

Start Postgres locally (example):

```bash
docker run -d --name cinq-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=cinq -p 5432:5432 postgres:16
```

Run migrations:

```bash
pnpm --filter web db:generate
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/cinq pnpm --filter web db:migrate
```

### Web

```bash
pnpm --filter web dev
```

Opens at http://localhost:3074

### Mobile

```bash
pnpm --filter mobile start
```

Set `EXPO_PUBLIC_API_URL` to your web dev server.

## Library API (manual sync glue)

| Method | Path                          | Description                              |
| ------ | ----------------------------- | ---------------------------------------- |
| GET    | `/api/library/snapshot`       | Full library pull for authenticated user |
| GET    | `/api/library/watchlists`     | List watchlists                          |
| POST   | `/api/library/watchlists`     | Create or upsert watchlist               |
| DELETE | `/api/library/watchlists/:id` | Delete watchlist                         |

Mobile calls `syncLibraryFromServer()` in `apps/mobile/src/lib/sync/library-api.ts` to hydrate local TanStack DB collections.

## Commands

| Command            | Description                      |
| ------------------ | -------------------------------- |
| `pnpm dev`         | Start all dev servers            |
| `pnpm check-types` | Typecheck all packages           |
| `pnpm quality`     | Lint + format check              |
| `pnpm deploy:web`  | Build and deploy web to Firebase |
