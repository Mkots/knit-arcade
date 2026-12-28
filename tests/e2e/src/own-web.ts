import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";

import { GATEWAY_KEY, OWN_API, OWN_WEB, PLAY, SANDBOX } from "@knit-arcade/browser/addresses";
import { REGISTRY_FILE } from "@knit-arcade/browser/registry";
import { expect } from "@playwright/test";

const application = fileURLToPath(new URL("../../../apps/web/", import.meta.url));

/**
 * What the stand-in answers by path. Without an entry nothing exists there, and `undefined` breaks every connection. A function
 * gets the question, may take its time, and breaks the connection if it throws.
 */
type Answers = Readonly<Record<string, unknown>> | undefined;

interface OwnWebOptions {
  /** With the parts of the platform that are not open yet. */
  readonly testPages?: boolean;
}

/** For an address that breaks the connection while others answer. */
export function broken(): never {
  throw new Error("Broken on purpose");
}

async function reply(
  answers: NonNullable<Answers>,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const { pathname, searchParams } = new URL(request.url ?? "/", OWN_API);
  const entry = answers[pathname];
  try {
    const answer: unknown = typeof entry === "function" ? await entry(searchParams) : entry;
    response.writeHead(answer === undefined ? 404 : 200, { "content-type": "application/json" });
    response.end(JSON.stringify(answer ?? {}));
  } catch {
    request.destroy();
  }
}

/**
 * A web application that has just started and has no copy of anything, with a stand-in for the API. The other one is shared by
 * all tests, and remembers what they did.
 */
export async function startOwnWeb(initial: Answers, { testPages = false }: OwnWebOptions = {}) {
  let answers = initial;
  const api = createServer((request, response) => {
    if (answers === undefined) {
      request.destroy();
      return;
    }
    void reply(answers, request, response);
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
        WEB_TEST_PAGES: String(testPages),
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
