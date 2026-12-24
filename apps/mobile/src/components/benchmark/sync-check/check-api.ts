import { ApiError } from "@/data-access-layer/api/errors";
import type { SyncApi } from "@/data-access-layer/event-sourced-sqlite/shared-lists/transport";

/** `pnpm serve:phone` in `apps/api`, reached through `adb reverse`. */
export const CHECK_SERVER = "http://127.0.0.1:8790";

export interface CheckApi extends SyncApi {
  /** While false, every call fails as it does without a connection. */
  network: { online: boolean; loseNextAnswer: boolean };
  requests: { push: number; pull: number };
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${CHECK_SERVER}${path}`, init);
  if (response.ok) return (await response.json()) as T;
  throw new ApiError({ code: "check", status: response.status, message: await response.text() });
}

/** Calls the API as `uid`, with a token from the check server instead of Firebase. */
export async function createCheckApi(uid: string): Promise<CheckApi> {
  const token = await fetchJson<string>(`/check/token?uid=${encodeURIComponent(uid)}`);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const network = { online: true, loseNextAnswer: false };
  const requests = { push: 0, pull: 0 };
  const offline = () => new ApiError({ code: "network_error", status: 0, message: "Offline" });

  return {
    network,
    requests,
    get: async (path, { params = {}, signal }) => {
      if (!network.online) throw offline();
      requests.pull += 1;
      const query = Object.entries(params).map(([name, value]) => `${name}=${value}`);
      return fetchJson(`${path}?${query.join("&")}`, { headers, signal });
    },
    post: async <T>(path: string, body: unknown, { signal }: { signal?: AbortSignal }) => {
      if (!network.online) throw offline();
      requests.push += 1;
      const json = body === undefined ? undefined : JSON.stringify(body);
      const answer = await fetchJson<T>(path, { method: "POST", headers, signal, body: json });
      if (!network.loseNextAnswer) return answer;
      network.loseNextAnswer = false;
      throw offline();
    },
  };
}

/** Prints a line in the check server's terminal. */
export async function reportToServer(label: string, value: unknown) {
  const body = JSON.stringify({ [label]: value });
  await fetch(`${CHECK_SERVER}/check/report`, { method: "POST", body }).catch(() => undefined);
}
