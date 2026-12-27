import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import {
  createTicketKeys,
  signTicket,
  ticketPrivateKeySchema,
  type TicketSubject,
} from "@knit-arcade/game-tickets";
import { vi } from "vitest";
import { z } from "zod";

import { type PlatformStandIn, startPlatformStandIn } from "./platform-stand-in.ts";
import { connectPage, PLATFORM_ORIGIN, type PlayClient } from "./play-client.ts";

const ENTRY = fileURLToPath(new URL("./counter-server.ts", import.meta.url));
const logSchema = z.looseObject({ msg: z.string(), port: z.number().optional() });

type Purpose = "start" | "resume";

interface GameServerProcess extends AsyncDisposable {
  readonly port: number;
  readonly process: ChildProcess;
  readonly platform: PlatformStandIn;
  /** The lines of the log. */
  readonly logs: readonly z.infer<typeof logSchema>[];
  /** What no log may contain: the credential, and every ticket so far. */
  readonly secrets: () => readonly string[];
  /** Resolves with the exit code. */
  readonly exited: Promise<number | null>;
  /** Replaces the process by a new one, as after a release. */
  readonly restart: () => Promise<GameServerProcess>;
  readonly connect: () => Promise<PlayClient>;
  readonly openDemo: (gameId?: string) => Promise<PlayClient>;
  /** A page that has asked for this paid session. */
  readonly openPaid: (sid?: string, purpose?: Purpose, gameId?: string) => Promise<PlayClient>;
}

/** Starts the Game Server with two counter games as a process of its own, beside a stand-in for the platform. */
export async function startGameServerProcess(): Promise<GameServerProcess> {
  const credential = randomUUID();
  const keys = createTicketKeys();
  const privateKey = ticketPrivateKeySchema.parse(keys.privateKey);
  const platform = await startPlatformStandIn(credential);
  const settings = {
    platformUrl: platform.url,
    credential,
    publicKeys: JSON.stringify({ first: keys.publicKey }),
  };
  const secrets: string[] = [credential];
  const sign = (subject: TicketSubject): string => {
    const ticket = signTicket(subject, { privateKey, keyId: "first", now: new Date() });
    secrets.push(ticket);
    return ticket;
  };

  async function start(): Promise<GameServerProcess> {
    const { child, logs, exited, port } = await spawnGameServer(settings);
    const connect = (): Promise<PlayClient> => connectPage(port);
    return {
      port,
      process: child,
      platform,
      logs,
      secrets: () => secrets,
      exited,
      connect,
      restart: async () => {
        child.kill("SIGKILL");
        await exited;
        return start();
      },
      openDemo: async (gameId = "counter") => {
        const page = await connect();
        page.hello({ gameId, mode: "demo" });
        return page;
      },
      openPaid: async (sid = randomUUID(), purpose = "start", gameId = "counter") => {
        const page = await connect();
        const ticket = sign({ sid, gid: gameId, mod: gameId, major: 1, purpose });
        page.hello({ gameId, mode: "paid", ticket });
        return page;
      },
      [Symbol.asyncDispose]: async () => {
        child.kill("SIGKILL");
        await exited;
        await platform[Symbol.asyncDispose]();
      },
    };
  }
  return start();
}

interface ServerSettings {
  /** The internal address of the platform. */
  readonly platformUrl: string;
  readonly credential: string;
  /** The public keys of the tickets, as the setting has them. */
  readonly publicKeys: string;
}

/** Runs the Game Server with two counter games, and returns when both can be played. */
export async function spawnGameServer({ platformUrl, credential, publicKeys }: ServerSettings) {
  const environment = {
    GAME_SERVER_PORT: "0",
    PLATFORM_ORIGINS: PLATFORM_ORIGIN,
    INTERNAL_API_URL: platformUrl,
    GAME_SERVER_CREDENTIAL: credential,
    TICKET_PUBLIC_KEYS: publicKeys,
  };
  const child = spawn(process.execPath, [ENTRY], {
    env: environment,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(child, "exit").then(([code]) => z.number().nullable().parse(code));
  const logs: z.infer<typeof logSchema>[] = [];
  createInterface({ input: child.stdout }).on("line", (line) => {
    logs.push(logSchema.parse(JSON.parse(line)));
  });
  const port = await vi.waitFor(
    () => {
      const listening = logs.find(({ msg }) => msg === "listening");
      if (listening?.port === undefined) throw new Error("The server does not listen");
      // Every game can be played.
      if (logs.filter(({ msg }) => msg === "worker ready").length < 2) {
        throw new Error("A worker is not ready");
      }
      return listening.port;
    },
    { timeout: 30_000 },
  );
  return { child, logs, exited, port };
}
