import * as SecureStore from "expo-secure-store";
import { z } from "zod";
import { setTraktConnected, setTraktDisconnected } from "@/store/trakt-store";
import {
  openApi,
  readUsername,
  refreshTokens,
  requestCode,
  revoke,
  TraktSignedOutError,
  waitForApproval,
  type TraktApi,
  type TraktCode,
  type TraktTokens,
} from "./api";

/** This phone's connection to Trakt. Only the device keystore has the tokens. */

const KEY_NAME = "trakt-tokens";
const HOUR = 3_600_000;
const savedSchema = z.object({ access: z.string(), refresh: z.string(), expiresAt: z.number() });

const save = (tokens: TraktTokens) => SecureStore.setItemAsync(KEY_NAME, JSON.stringify(tokens));

async function load(): Promise<TraktTokens> {
  const text = await SecureStore.getItemAsync(KEY_NAME).catch(() => null);
  // Unreadable, for example when it was restored to another phone.
  if (!text) throw new TraktSignedOutError();
  return savedSchema.parse(JSON.parse(text));
}

let refreshing: Promise<string> | undefined;

/** A token that still works. Refreshes one at a time: a second refresh with the same token is refused. */
async function getToken(): Promise<string> {
  if (refreshing) return refreshing;
  const tokens = await load();
  if (tokens.expiresAt > Date.now() + HOUR) return tokens.access;
  refreshing ??= refreshTokens(tokens.refresh)
    .then(async (fresh) => {
      await save(fresh);
      return fresh.access;
    })
    .finally(() => (refreshing = undefined));
  return refreshing;
}

/** Runs work with Trakt. When Trakt has ended the connection, Cinq shows that it isn't connected. */
export async function withTrakt<T>(signal: AbortSignal, work: (api: TraktApi) => Promise<T>): Promise<T> {
  try {
    return await work(openApi(getToken, signal));
  } catch (error) {
    if (error instanceof TraktSignedOutError) {
      await SecureStore.deleteItemAsync(KEY_NAME);
      setTraktDisconnected(error.message);
    }
    throw error;
  }
}

/** `onCode` gets the code to approve on Trakt, and null once that is done. */
export async function connect(signal: AbortSignal, onCode: (code: TraktCode | null) => void) {
  const code = await requestCode(signal);
  onCode(code);
  await save(await waitForApproval(code, signal));
  onCode(null);
  // Only shown: it also works without a name.
  setTraktConnected(await withTrakt(signal, readUsername).catch(() => null));
}

export async function disconnect() {
  const tokens = await load().catch(() => null);
  await SecureStore.deleteItemAsync(KEY_NAME);
  setTraktDisconnected();
  if (tokens) await revoke(tokens.access);
}
