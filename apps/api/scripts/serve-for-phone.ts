/**
 * The real API on an empty local D1, for the sync check in `apps/mobile`
 * (`cinq://sync-check`). It accepts only tokens that it signed itself, and only
 * this computer can reach it. A phone gets there through adb:
 *
 *   pnpm serve:phone
 *   adb reverse tcp:8790 tcp:8790
 */
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { generateKeyPair, SignJWT } from "jose";
import app from "../src/index";
import type { Bindings } from "../src/lib/env";
import { setFirebaseKeySource } from "../src/middleware/auth";
import { createLocalDatabase } from "./local-database";

const PORT = 8790;
const PROJECT_ID = "cinq-phone-check";

const { database } = await createLocalDatabase();
const { publicKey, privateKey } = await generateKeyPair("RS256");
setFirebaseKeySource(publicKey);
const env: Bindings = { TMDB_API_KEY: "unused", FIREBASE_PROJECT_ID: PROJECT_ID, DB: database };

function signToken(uid: string) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ name: uid, auth_time: now - 60 })
    .setProtectedHeader({ alg: "RS256", kid: "phone-check" })
    .setSubject(uid)
    .setAudience(PROJECT_ID)
    .setIssuer(`https://securetoken.google.com/${PROJECT_ID}`)
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 24 * 60 * 60)
    .sign(privateKey);
}

async function answer(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/check/token")
    return Response.json(await signToken(searchParams.get("uid") ?? "check"));
  if (pathname === "/check/report") {
    console.log(await request.text());
    return new Response(null, { status: 204 });
  }
  return app.fetch(request, env);
}

createServer(async (incoming, outgoing) => {
  const hasBody = incoming.method !== "GET" && incoming.method !== "HEAD";
  const request = new Request(`http://127.0.0.1:${PORT}${incoming.url}`, {
    method: incoming.method,
    headers: incoming.headers as Record<string, string>,
    body: hasBody ? (Readable.toWeb(incoming) as ReadableStream) : undefined,
    ...(hasBody ? { duplex: "half" } : {}),
  });
  const response = await answer(request).catch((error: unknown) => {
    console.error(error);
    return new Response("The check server failed", { status: 500 });
  });
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log(`Ready on http://127.0.0.1:${PORT}`));
