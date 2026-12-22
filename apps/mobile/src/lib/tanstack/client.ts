import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient, type Query } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";

/** Retry network failures and 5xx; never 4xx (a 429 must not be retried in a loop). */
function shouldRetry(failureCount: number, error: unknown) {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status > 0 && status < 500) return false;
  return failureCount < 2;
}

/**
 * The single QueryClient for the app. TanStack DB's query collections
 * (`@/data-access-layer/tmdb/collections`) are bound to this instance too, so
 * collection subsets and plain `useQuery` reads share one cache.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: shouldRetry,
    },
  },
});

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "cinq-query-cache",
  throttleTime: 2000,
});

/**
 * Only small, re-usable data is persisted to disk: genre lists and discover
 * pages (instant first paint on cold start). Details and search stay in memory.
 */
function shouldPersistQuery(query: Query) {
  if (query.state.status !== "success") return false;
  const [scope, kind] = query.queryKey as unknown[];
  return scope === "tmdb" && (kind === "genres" || kind === "discover");
}

export const persistOptions = {
  persister: asyncStoragePersister,
  maxAge: 1000 * 60 * 60 * 24,
  // Bump to drop every persisted entry after a breaking change to row shapes.
  buster: "discover-v1",
  dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
};

export { asyncStoragePersister, PersistQueryClientProvider };
