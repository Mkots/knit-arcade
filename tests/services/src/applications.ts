import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";

import { ownServices } from "./own-services.ts";
import { refuseProduction } from "./refuse-production.ts";

const START_MS = 30_000;
const KEY_ID = "tests";
const apps = new URL("../../../apps/", import.meta.url);
const locate = (path: string): string => fileURLToPath(new URL(path, apps));

/** Where everything of a suite runs on this computer. Each suite has ports of its own. */
export interface Addresses {
  readonly web: string;
  readonly api: string;
  readonly internalApi: string;
  /** Pictures, and the clients of games. */
  readonly media: string;
  /** With the protocol of a web socket. */
  readonly gameServer: string;
}

interface Options {
  readonly suite: string;
  readonly addresses: Addresses;
  /** The list of games for developers. */
  readonly games?: readonly object[];
  /** Whether the Game Server runs as well. */
  readonly hasGameServer?: boolean;
}

interface Program {
  readonly command: readonly [string, ...string[]];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  /** Answers when the program is ready. */
  readonly url: string;
}

/** A program that can end without a warning, and start again. */
interface Running extends AsyncDisposable {
  readonly kill: () => Promise<void>;
  readonly start: () => Promise<void>;
}

interface Applications extends AsyncDisposable {
  readonly databaseUrl: string;
  readonly api: Pick<Running, "kill" | "start">;
  readonly gameServer: Pick<Running, "kill" | "start"> | undefined;
}

/** What decides about games, for the API and for the command that publishes definitions. */
export function describeCatalogSettings({ web, media }: Pick<Addresses, "web" | "media">) {
  return { WEB_ORIGIN: web, TRUSTED_GAME_ORIGINS: media, MEDIA_PUBLIC_URL: `${media}/media` };
}

/** Starts the built applications with stores of their own. */
export async function startApplications({
  suite,
  addresses,
  games = [],
  hasGameServer = false,
}: Options): Promise<Applications> {
  await Promise.all(Object.values(addresses).map((address) => refuseProduction(address)));
  await using stack = new AsyncDisposableStack();
  const { databaseUrl, valkeyUrl } = stack.use(await ownServices(suite));
  const directory = stack.use(await mkdtempDisposable(join(tmpdir(), `knit-arcade-${suite}-`)));
  const gamesFile = join(directory.path, "games.json");
  await writeFile(gamesFile, JSON.stringify(games));

  const programs = describePrograms(addresses, { databaseUrl, valkeyUrl, gamesFile });
  const api = stack.use(await startProgram(programs.api));
  stack.use(await startProgram(programs.web));
  const gameServer = hasGameServer ? stack.use(await startProgram(programs.gameServer)) : undefined;
  const running = stack.move();
  return { databaseUrl, api, gameServer, [Symbol.asyncDispose]: () => running.disposeAsync() };
}

interface Places {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  readonly gamesFile: string;
}

function describePrograms(
  addresses: Addresses,
  { databaseUrl, valkeyUrl, gamesFile }: Places,
): Record<"api" | "web" | "gameServer", Program> {
  const { web, api, internalApi, media, gameServer } = addresses;
  const ticketKeys = createTicketKeys();
  const credential = randomBytes(32).toString("base64url");
  const common = { PATH: process.env["PATH"], NODE_ENV: "production" };
  const gateway = { GATEWAY_KEY: randomBytes(32).toString("base64url") };
  const node = [process.execPath, "dist/main.mjs"] as const;
  return {
    api: {
      command: node,
      cwd: locate("api"),
      url: `${api}/health/ready`,
      env: {
        ...common,
        ...gateway,
        ...describeCatalogSettings(addresses),
        DATABASE_URL: databaseUrl,
        VALKEY_URL: valkeyUrl,
        API_PORT: new URL(api).port,
        INTERNAL_HOST: "localhost",
        INTERNAL_PORT: new URL(internalApi).port,
        TICKET_PRIVATE_KEY: ticketKeys.privateKey,
        TICKET_KEY_ID: KEY_ID,
        GAME_SERVER_CREDENTIAL: credential,
        // Nobody reads the message for a new player. It waits, and nothing depends on it.
        SMTP_URL: "smtp://localhost:9",
        MAIL_FROM: "Knit Arcade <arcade@knit-arcade.example>",
        LOG_LEVEL: "error",
      },
    },
    web: {
      command: [
        locate("web/node_modules/.bin/srvx"),
        "--prod",
        "-s",
        "../client",
        "dist/server/server.js",
      ],
      cwd: locate("web"),
      url: `${web}/live`,
      env: {
        ...common,
        ...gateway,
        PORT: new URL(web).port,
        API_URL: api,
        API_INTERNAL_URL: api,
        WEB_ORIGIN: web,
        GAME_MANIFESTS_FILE: gamesFile,
        TRUSTED_GAME_ORIGINS: media,
        GAME_SERVER_URL: gameServer,
        SENTRY_ENVIRONMENT: "test",
      },
    },
    gameServer: {
      command: node,
      cwd: locate("game-server"),
      url: `${gameServer.replace(/^ws/, "http")}/health/ready`,
      env: {
        ...common,
        GAME_SERVER_PORT: new URL(gameServer).port,
        PLATFORM_ORIGINS: web,
        INTERNAL_API_URL: internalApi,
        GAME_SERVER_CREDENTIAL: credential,
        TICKET_PUBLIC_KEYS: JSON.stringify({ [KEY_ID]: ticketKeys.publicKey }),
        LOG_LEVEL: "error",
      },
    },
  };
}

async function startProgram(program: Program): Promise<Running> {
  let child = await launch(program);
  return {
    kill: () => end(child, "SIGKILL"),
    start: async () => {
      child = await launch(program);
    },
    [Symbol.asyncDispose]: () => end(child, "SIGTERM"),
  };
}

async function launch({ command, cwd, env, url }: Program): Promise<ChildProcess> {
  const [file, ...args] = command;
  // The web application writes a line for each request to its output, and mistakes to the other one.
  const child = spawn(file, args, { cwd, env, stdio: ["ignore", "ignore", "inherit"] });
  try {
    await waitFor(url, child);
  } catch (error) {
    await end(child, "SIGTERM");
    throw error;
  }
  return child;
}

async function waitFor(url: string, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + START_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    const answer = await fetch(url).catch(() => undefined);
    if (answer?.ok === true) return;
    await wait(200);
  }
  throw new Error(`Nothing answers at ${url}. Run pnpm build first`);
}

async function end(child: ChildProcess, signal: NodeJS.Signals): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit");
  child.kill(signal);
  await exited;
}
