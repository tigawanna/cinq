import type { OutboundEvent, PullResponse, PushResponse, SyncTransport } from "event-sourced-sqlite";
import { apiGet, apiPost } from "../../api/client";
import { isApiError } from "../../api/errors";

/** The calls that sync makes. A test can pass its own. */
export interface SyncApi {
  get: <T>(path: string, options: { params?: Record<string, number>; signal?: AbortSignal }) => Promise<T>;
  post: <T>(path: string, body: unknown, options: { signal?: AbortSignal }) => Promise<T>;
}

const cinqApi: SyncApi = { get: apiGet, post: apiPost };

/**
 * The event log counts every error with an HTTP status as an answer about the edit, and
 * gives the edit up after a few. Being offline, signed out or rate limited says
 * nothing about the edit, so only "too large" keeps its status: that makes it send less.
 */
async function hideStatus<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    if (!isApiError(error) || error.status === 413) throw error;
    throw new Error(error.message, { cause: error });
  }
}

export function createSharedListsTransport(api: SyncApi = cinqApi): SyncTransport {
  return {
    push: (events: readonly OutboundEvent[], options) =>
      hideStatus(api.post<PushResponse>("/v1/sync", events, { signal: options?.signal })),
    pull: (since, options) =>
      hideStatus(api.get<PullResponse>("/v1/sync", { params: { since }, signal: options?.signal })),
  };
}
