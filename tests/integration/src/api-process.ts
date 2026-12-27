import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";
import { z } from "zod";

/** The file that starts the API. */
export const API_ENTRY = fileURLToPath(new URL("../../../apps/api/src/main.ts", import.meta.url));
const logSchema = z.object({ msg: z.string(), port: z.number().optional() });

interface ApiProcess {
  readonly url: string;
  /** The address for other processes of the platform. */
  readonly internalUrl: string;
  readonly process: ChildProcess;
  /** Resolves with the exit code. */
  readonly exited: Promise<number | null>;
  /** Resolves when the API writes this message to its log. */
  waitForLog(message: string): Promise<void>;
}

/** Starts the API as a process of its own on a free port. */
export async function startApi(
  databaseUrl: string,
  valkeyUrl: string,
  settings: Readonly<Record<string, string>> = {},
): Promise<ApiProcess & AsyncDisposable> {
  const api = spawn(process.execPath, [API_ENTRY], {
    env: {
      DATABASE_URL: databaseUrl,
      VALKEY_URL: valkeyUrl,
      API_PORT: "0",
      INTERNAL_PORT: "0",
      TICKET_PRIVATE_KEY: createTicketKeys().privateKey,
      TICKET_KEY_ID: "test",
      GAME_SERVER_CREDENTIAL: randomUUID(),
      WEB_ORIGIN: "http://localhost:3000",
      TRUSTED_GAME_ORIGINS: "http://localhost:4100",
      MEDIA_PUBLIC_URL: "http://localhost:9000/assets",
      GATEWAY_KEY: randomUUID(),
      ...settings,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(api, "exit").then(([code]) => z.number().nullable().parse(code));
  const waiting = new Map<string, () => void>();
  const listening = Promise.withResolvers<number>();
  const listeningInternally = Promise.withResolvers<number>();
  // Has no effect once the API listens.
  for (const start of [listening, listeningInternally]) {
    void exited.then((code) => start.reject(new Error(`The API exited with ${code}`)));
  }

  createInterface({ input: api.stdout }).on("line", (line) => {
    const { msg, port } = logSchema.parse(JSON.parse(line));
    if (msg === "listening" && port !== undefined) listening.resolve(port);
    if (msg === "listening internally" && port !== undefined) listeningInternally.resolve(port);
    waiting.get(msg)?.();
  });

  const [port, internalPort] = await Promise.all([listening.promise, listeningInternally.promise]);
  return {
    url: `http://127.0.0.1:${port}`,
    internalUrl: `http://127.0.0.1:${internalPort}`,
    process: api,
    exited,
    waitForLog: (message) =>
      new Promise((resolve) => {
        waiting.set(message, resolve);
      }),
    [Symbol.asyncDispose]: async () => {
      api.kill("SIGKILL");
      await exited;
    },
  };
}
