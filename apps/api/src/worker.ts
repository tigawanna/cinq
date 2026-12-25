import { durableObjects, jazzWorker, type JazzWorkerEnv } from "jazz-tools/cloudflare";
import api from "./index";
import { createCinqJazz } from "./jazz";
import type { Bindings } from "./lib/env";
import { installJsonColumns } from "./lib/json-columns";
import { accountRoutes } from "./routes/account";

type Env = Bindings & JazzWorkerEnv;

installJsonColumns();

const jazz = jazzWorker(
  (env: Env) => {
    const handle = createCinqJazz({
      // Asleep between messages: awake time is what Durable Objects cost.
      store: durableObjects({ binding: env.JAZZ, lifecycle: "hibernate" }),
      firebaseProjectId: env.FIREBASE_PROJECT_ID,
    });
    return { jazz: handle, fetch: (request) => accountRoutes(handle).fetch(request) };
  },
  // Cinq stores no files, so no R2 bucket, which would need a payment method.
  { blobs: "sqlite" },
);

export const { JazzBackend } = jazz;

export class JazzCore extends jazz.JazzCore {
  // After a crash, Jazz starts a fresh engine in the same object, without what was installed.
  override fetch(request: Request) {
    installJsonColumns();
    return super.fetch!(request);
  }
}

const isJazz = (path: string) =>
  path === "/jazz" || path.startsWith("/jazz/") || path === "/v1/account";

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return isJazz(new URL(request.url).pathname)
      ? jazz.fetch(request, env)
      : api.fetch(request, env, ctx);
  },
};
