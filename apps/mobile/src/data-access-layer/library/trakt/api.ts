import { z } from "zod";
import { BackupError } from "../backup/format";

/**
 * Trakt's API: https://developer.trakt.tv/docs. Signing in uses the device code: Cinq shows a code,
 * the user approves it on Trakt's page, and Cinq asks Trakt whether they did. No secret, no server of
 * ours and no address to come back to.
 */

/** Public, like in every app that uses Trakt. Of the Development app: it lets in 16 invited people. */
const CLIENT_ID = "dvBfP68irpjBDMVhwka8_MJfxiFZHXvmBU3id4TcBGA";
/** Has to match the app on developer.trakt.tv. Nothing opens it. */
const REDIRECT_URI = "cinq://trakt";
const AUTH = "https://auth.trakt.tv/oauth";
const API = "https://api.trakt.tv";
/** Trakt's usual maximum. It lowers a number that is too high. */
const PAGE_SIZE = 250;
const TRIES = 5;

export interface TraktCode {
  userCode: string;
  /** Trakt's page, with the code filled in. */
  url: string;
  deviceCode: string;
  interval: number;
  expiresAt: number;
}

export interface TraktTokens {
  access: string;
  /** Works once. Every refresh gives a new one. */
  refresh: string;
  expiresAt: number;
}

const codeSchema = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_url: z.url(),
  expires_in: z.number(),
  interval: z.number(),
});
const tokenSchema = z
  .object({ access_token: z.string(), refresh_token: z.string(), expires_in: z.number() })
  .transform(
    (row): TraktTokens => ({
      access: row.access_token,
      refresh: row.refresh_token,
      expiresAt: Date.now() + row.expires_in * 1000,
    }),
  );
const listSchema = z.object({ ids: z.object({ trakt: z.number().int() }) });

const UNREACHABLE = "Couldn't reach Trakt. Check your connection and try again.";
const EXPIRED = "The code has expired. Connect again to get a new one.";

/** Trakt no longer accepts the tokens, for example because the user removed Cinq there. */
export class TraktSignedOutError extends BackupError {
  constructor() {
    super("Trakt ended the connection. Connect again.");
  }
}

const seconds = (count: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, count * 1000);
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, { once: true });
  });

interface SendOptions {
  signal?: AbortSignal;
  token?: string;
  body?: object;
}

/** Null when Trakt can't be reached. */
async function send(url: string, { signal, token, body }: SendOptions) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "Cinq/1.0.0",
    "trakt-api-version": "2",
    "trakt-api-key": CLIENT_ID,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(url, {
      method: body ? "POST" : "GET",
      headers,
      signal,
      body: body && JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

const authenticate = (path: string, body: object, signal?: AbortSignal) =>
  send(`${AUTH}${path}`, { signal, body: { ...body, client_id: CLIENT_ID } });

export async function requestCode(signal: AbortSignal): Promise<TraktCode> {
  const response = await authenticate("/device/code", {}, signal);
  if (!response) throw new BackupError(UNREACHABLE);
  if (!response.ok) throw new BackupError("Trakt didn't give a code. Try again later.");
  const code = codeSchema.parse(await response.json());
  return {
    userCode: code.user_code,
    url: `${code.verification_url}?user_code=${encodeURIComponent(code.user_code)}`,
    deviceCode: code.device_code,
    interval: code.interval,
    expiresAt: Date.now() + code.expires_in * 1000,
  };
}

/** Waits until the user has approved the code. */
export async function waitForApproval(code: TraktCode, signal: AbortSignal): Promise<TraktTokens> {
  let { interval } = code;
  while (Date.now() < code.expiresAt) {
    await seconds(interval, signal);
    const response = await authenticate("/device/token", { code: code.deviceCode }, signal);
    if (response?.ok) return tokenSchema.parse(await response.json());
    if (response?.status === 418) throw new BackupError("Cinq wasn't approved on Trakt.");
    if (response && [404, 409, 410].includes(response.status)) throw new BackupError(EXPIRED);
    if (response?.status === 429) interval += 1;
    // 400: not approved yet. Without an answer the phone may just be offline while Trakt's page is open.
  }
  throw new BackupError(EXPIRED);
}

export async function refreshTokens(refresh: string): Promise<TraktTokens> {
  const body = { refresh_token: refresh, grant_type: "refresh_token", redirect_uri: REDIRECT_URI };
  const response = await authenticate("/token", body);
  if (response?.ok) return tokenSchema.parse(await response.json());
  if (response && [400, 401, 403].includes(response.status)) throw new TraktSignedOutError();
  throw new BackupError(UNREACHABLE);
}

/** Not worth an error: without it the token ends by itself after 7 days. */
export const revoke = (token: string) => authenticate("/revoke", { token });

export interface TraktApi {
  get: (path: string) => Promise<Response>;
  /** Never sent twice: Trakt would count everything in it as watched again. */
  post: (path: string, body: object) => Promise<Response>;
  signal: AbortSignal;
}

/** `getToken` is asked for every request, because a token can end during a long read. */
export function openApi(getToken: () => Promise<string>, signal: AbortSignal): TraktApi {
  const request = async (path: string, tries: number, body?: object): Promise<Response> => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await send(`${API}${path}`, { signal, token: await getToken(), body });
      if (response?.ok) return response;
      if (response?.status === 401) throw new TraktSignedOutError();
      const isBusy = response?.status === 429;
      const isPassing = !response || isBusy || response.status >= 500;
      if (!isPassing) throw new BackupError(`Trakt refused a request from Cinq (${response.status}).`);
      // Trakt didn't look at a request that came too soon, so that one can always go again.
      if (attempt >= (isBusy ? TRIES : tries)) throw new BackupError(response ? "Trakt is busy. Try again later." : UNREACHABLE);
      await seconds(Number(response?.headers.get("Retry-After")) || 2 ** attempt, signal);
    }
  };
  return {
    signal,
    get: (path) => request(path, TRIES),
    post: (path, body) => request(path, 1, body),
  };
}

export async function readUsername(api: TraktApi): Promise<string | null> {
  const found = z.object({ user: z.object({ username: z.string() }) }).safeParse(await (await api.get("/users/settings")).json());
  return found.data?.user.username ?? null;
}

/** Changes whenever the user does something on Trakt. */
export async function readActivity(api: TraktApi): Promise<string> {
  return z.object({ all: z.string() }).parse(await (await api.get("/sync/last_activities")).json()).all;
}

interface Pages {
  rows: unknown[];
  /** False when Trakt says there are more: something was removed there while Cinq was reading. */
  isComplete: boolean;
}

async function readPages(api: TraktApi, path: string, onRows: (added: number) => void = () => undefined): Promise<Pages> {
  const rows: unknown[] = [];
  for (let page = 1; ; page += 1) {
    const separator = path.includes("?") ? "&" : "?";
    const response = await api.get(`${path}${separator}page=${page}&limit=${PAGE_SIZE}`);
    const found = z.array(z.unknown()).parse(await response.json());
    rows.push(...found);
    onRows(found.length);
    const pages = response.headers.get("X-Pagination-Page-Count");
    // Without the header it wasn't split in pages: asking on would give the same rows forever.
    if (found.length === 0 || !pages || page >= Number(pages)) {
      return { rows, isComplete: rows.length >= Number(response.headers.get("X-Pagination-Item-Count")) };
    }
  }
}

/**
 * What was watched, under the names that the same rows have in the ZIP people can download, so that
 * `readTraktFiles` reads both.
 */
export async function readHistory(api: TraktApi, onRows?: (added: number) => void) {
  const read = (path: string) => readPages(api, path, onRows);
  const files = new Map<string, unknown[]>();
  files.set("hidden-progress-watched-1.json", (await read("/users/hidden/progress_watched?type=show")).rows);
  files.set("hidden-progress-watched-2.json", (await read("/users/hidden/dropped")).rows);
  // Says how many episodes are out and whether a show has ended. The history is too long to ask that per row.
  files.set("watched-shows.json", (await read("/sync/watched/shows?extended=full,noseasons")).rows);
  const history = await read("/sync/history");
  files.set("watched-history.json", history.rows);
  return { files, isComplete: history.isComplete };
}

/** The history and the lists. */
export async function readAccount(api: TraktApi, onRows: (count: number) => void) {
  let count = 0;
  const add = (added: number) => onRows((count += added));
  const read = async (path: string) => (await readPages(api, path, add)).rows;
  const files = new Map<string, unknown[]>();
  files.set("lists-watchlist.json", await read("/sync/watchlist"));
  files.set("lists-favorites.json", await read("/sync/favorites"));
  const lists = await read("/users/me/lists");
  files.set("lists-lists.json", lists);
  for (const list of lists) {
    const id = listSchema.safeParse(list).data?.ids.trakt;
    if (id) files.set(`lists-list-${id}-.json`, await read(`/users/me/lists/${id}/items/movie,show,season,episode`));
  }
  const history = await readHistory(api, add);
  return new Map([...files, ...history.files]);
}

export interface WatchedItems {
  episodes: readonly { show_id: number; season: number; episode: number; watched_at: Date }[];
  movies: readonly { tmdb_id: number; watched_at: Date }[];
}

/** The import writes 1970 when Trakt didn't know the time, so send it back the same way. */
const toTraktTime = (time: Date) => (time.getTime() === 0 ? "unknown" : time.toISOString());

/** Adds plays to the history on Trakt, or removes every play of these episodes and movies. */
export async function writeHistory(api: TraktApi, change: "add" | "remove", { episodes, movies }: WatchedItems) {
  const when = (watched_at: Date) => (change === "add" ? { watched_at: toTraktTime(watched_at) } : {});
  const shows = new Map<number, Map<number, object[]>>();
  for (const { show_id, season, episode, watched_at } of episodes) {
    const seasons = shows.get(show_id) ?? new Map<number, object[]>();
    seasons.set(season, [...(seasons.get(season) ?? []), { number: episode, ...when(watched_at) }]);
    shows.set(show_id, seasons);
  }
  await api.post(change === "add" ? "/sync/history" : "/sync/history/remove", {
    movies: movies.map((row) => ({ ids: { tmdb: row.tmdb_id }, ...when(row.watched_at) })),
    shows: [...shows].map(([tmdb, seasons]) => ({
      ids: { tmdb },
      seasons: [...seasons].map(([number, rows]) => ({ number, episodes: rows })),
    })),
  });
  // Trakt takes one write per second.
  await seconds(1, api.signal);
}
