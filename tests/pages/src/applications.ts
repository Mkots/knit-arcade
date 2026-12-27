import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";
import { ownServices, refuseProduction } from "@knit-arcade/test-services";

import { API, GAME_SERVER, INTERNAL_API, MEDIA, WEB } from "./addresses.ts";

const START_MS = 30_000;
const apps = new URL("../../../apps/", import.meta.url);
const locate = (path: string): string => fileURLToPath(new URL(path, apps));

/** What decides about games, for the API and for the command that publishes definitions. */
export const CATALOG_SETTINGS = {
  WEB_ORIGIN: WEB,
  TRUSTED_GAME_ORIGINS: MEDIA,
  MEDIA_PUBLIC_URL: `${MEDIA}/media`,
};

/** A game of the list for developers starts at its address. One of the catalog only starts with a choice on its own page. */
export const LISTED_GAME = {
  id: "laboratory",
  title: "Laboratory",
  entryUrl: `${MEDIA}/game/`,
  protocolVersions: [1],
  capabilities: ["play"],
};

interface Applications extends AsyncDisposable {
  readonly databaseUrl: string;
}

/** Starts the built API and the built web application with stores of their own. */
export async function startApplications(): Promise<Applications> {
  await Promise.all([WEB, API, MEDIA].map((address) => refuseProduction(address)));
  await using stack = new AsyncDisposableStack();
  const { databaseUrl, valkeyUrl } = stack.use(await ownServices("pages"));
  const directory = stack.use(await mkdtempDisposable(join(tmpdir(), "knit-arcade-pages-")));
  const games = join(directory.path, "games.json");
  await writeFile(games, JSON.stringify([LISTED_GAME]));

  const ticketKeys = createTicketKeys();
  const gatewayKey = randomBytes(32).toString("base64url");
  const common = { PATH: process.env["PATH"], NODE_ENV: "production", GATEWAY_KEY: gatewayKey };
  const start = async (
    command: readonly [string, ...string[]],
    options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv; readonly url: string },
  ): Promise<void> => {
    const [program, ...args] = command;
    const { cwd, env } = options;
    // The web application writes a line for each request to its output, and mistakes to the other one.
    const child = spawn(program, args, { cwd, env, stdio: ["ignore", "ignore", "inherit"] });
    stack.defer(() => stop(child));
    await waitFor(options.url, child);
  };

  await start([process.execPath, "dist/main.mjs"], {
    cwd: locate("api"),
    url: `${API}/health/ready`,
    env: {
      ...common,
      ...CATALOG_SETTINGS,
      DATABASE_URL: databaseUrl,
      VALKEY_URL: valkeyUrl,
      API_PORT: new URL(API).port,
      INTERNAL_HOST: "localhost",
      INTERNAL_PORT: new URL(INTERNAL_API).port,
      TICKET_PRIVATE_KEY: ticketKeys.privateKey,
      TICKET_KEY_ID: "pages",
      GAME_SERVER_CREDENTIAL: randomBytes(32).toString("base64url"),
      // Nobody reads the message for the new player. It waits, and the pages do not depend on it.
      SMTP_URL: "smtp://localhost:4616",
      MAIL_FROM: "Knit Arcade <arcade@knit-arcade.example>",
      LOG_LEVEL: "error",
    },
  });
  await start(
    [locate("web/node_modules/.bin/srvx"), "--prod", "-s", "../client", "dist/server/server.js"],
    {
      cwd: locate("web"),
      url: `${WEB}/live`,
      env: {
        ...common,
        PORT: new URL(WEB).port,
        API_URL: API,
        API_INTERNAL_URL: API,
        WEB_ORIGIN: WEB,
        GAME_MANIFESTS_FILE: games,
        TRUSTED_GAME_ORIGINS: MEDIA,
        GAME_SERVER_URL: GAME_SERVER,
        SENTRY_ENVIRONMENT: "test",
      },
    },
  );
  const running = stack.move();
  return { databaseUrl, [Symbol.asyncDispose]: () => running.disposeAsync() };
}

async function waitFor(url: string, child: ChildProcess): Promise<void> {
  const end = Date.now() + START_MS;
  while (Date.now() < end) {
    if (child.exitCode !== null) break;
    const answer = await fetch(url).catch(() => undefined);
    if (answer?.ok === true) return;
    await wait(200);
  }
  throw new Error(`Nothing answers at ${url}. Run pnpm build first`);
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  await exited;
}
