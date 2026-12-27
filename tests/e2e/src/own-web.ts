import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { expect } from "@playwright/test";

import { GATEWAY_KEY, OWN_API, OWN_WEB, PLAY, SANDBOX } from "./addresses.ts";
import { REGISTRY_FILE } from "./registry.ts";

const application = fileURLToPath(new URL("../../../apps/web/", import.meta.url));

/** What the stand-in answers by path. Without an entry nothing exists there, and `undefined` breaks every connection. */
type Answers = Readonly<Record<string, unknown>> | undefined;

/**
 * A web application that has just started and has no copy of anything, with a stand-in for the API. The other one is shared by
 * all tests, and remembers what they did.
 */
export async function startOwnWeb(initial: Answers) {
  let answers = initial;
  const api = createServer((request, response) => {
    if (answers === undefined) {
      request.destroy();
      return;
    }
    const answer = answers[new URL(request.url ?? "/", OWN_API).pathname];
    response.writeHead(answer === undefined ? 404 : 200, { "content-type": "application/json" });
    response.end(JSON.stringify(answer ?? {}));
  });
  api.listen(Number(new URL(OWN_API).port));

  const web = spawn(
    "node_modules/.bin/srvx",
    ["--prod", "-s", "../client", "dist/server/server.js"],
    {
      cwd: application,
      env: {
        PATH: process.env["PATH"],
        NODE_ENV: "production",
        PORT: new URL(OWN_WEB).port,
        API_URL: OWN_API,
        API_INTERNAL_URL: OWN_API,
        GATEWAY_KEY,
        WEB_ORIGIN: OWN_WEB,
        GAME_MANIFESTS_FILE: REGISTRY_FILE,
        TRUSTED_GAME_ORIGINS: SANDBOX,
        GAME_SERVER_URL: PLAY,
        SENTRY_ENVIRONMENT: "test",
      },
      stdio: "ignore",
    },
  );
  await expect(async () => {
    expect((await fetch(new URL("/settings", OWN_WEB))).status).toBe(200);
  }).toPass({ timeout: 20_000 });

  return {
    answer: (next: Answers) => {
      answers = next;
    },
    [Symbol.asyncDispose]: async () => {
      const exited = once(web, "exit");
      web.kill("SIGTERM");
      await exited;
      api.closeAllConnections();
      api.close();
    },
  };
}
