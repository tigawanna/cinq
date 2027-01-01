import type { OutboundEvent, PullResponse, PushResponse, SyncTransport } from "event-sourced-sqlite";
import { isApiError } from "@/data-access-layer/api/errors";

/** Changes per request. Our server takes no more at once, see `MAX_PUSH_EVENTS` in `apps/api`. */
export const PUSH_BATCH = 50;

/** The calls that a sync makes. Tests pass their own. */
export interface SyncApi {
  get: <T>(path: string, options: { params?: Record<string, number>; signal?: AbortSignal }) => Promise<T>;
  post: <T>(path: string, body: unknown, options: { signal?: AbortSignal }) => Promise<T>;
}

/**
 * The event log takes every error with an HTTP status as an answer about the change, and gives the change
 * up after a few. Being signed out or rate limited says nothing about the change, so only "too large" keeps its
 * status: that makes it send less at once.
 */
async function hideStatus<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    if (!isApiError(error) || error.status === 413) throw error;
    throw new Error(error.message, { cause: error });
  }
}

export const createTransport = (api: SyncApi): SyncTransport => ({
  push: (events: readonly OutboundEvent[], options) =>
    hideStatus(api.post<PushResponse>("/v1/sync", events, { signal: options?.signal })),
  pull: (since, options) => hideStatus(api.get<PullResponse>("/v1/sync", { params: { since }, signal: options?.signal })),
});
