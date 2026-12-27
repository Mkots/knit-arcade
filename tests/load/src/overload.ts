import { setTimeout as sleep } from "node:timers/promises";

import { walletSchema } from "@knit-arcade/contracts";
import type { ByeReason } from "@knit-arcade/play-protocol";

import { type Connection, connect } from "./connection.ts";
import type { GameLoad } from "./games.ts";
import type { Ask } from "./requests.ts";

/** Guests of the same address share a limit of 5 demos, which must not decide before that of all demos. */
const GUESTS_PER_ADDRESS = 4;

interface DemoOptions {
  readonly web: string;
  readonly gameServer: string;
  readonly guest: number;
  readonly game: GameLoad;
}

export interface Demo {
  readonly at: number;
  /** Nothing if the demo began. */
  readonly refused: ByeReason | "connection_lost" | undefined;
  /** From the question to the answer. */
  readonly ms: number;
  readonly connection: Connection;
}

/** Asks the Game Server for a demo as a page does, and keeps it open. */
export async function openDemo({ web, gameServer, guest, game }: DemoOptions): Promise<Demo> {
  const at = performance.now();
  const welcomed = Promise.withResolvers<undefined>();
  const connection = connect(
    {
      url: gameServer,
      origin: web,
      forwardedFor: `203.0.113.${Math.floor(guest / GUESTS_PER_ADDRESS) + 1}`,
    },
    {
      hello: { type: "hello", gameId: game.gameId, clientVersion: "1.0.0", mode: "demo" },
      receive: ({ type }) => {
        if (type === "welcome") welcomed.resolve(undefined);
      },
    },
  );
  const end = async (): Promise<Demo["refused"]> => (await connection.closed) ?? "connection_lost";
  const refused = await Promise.race([welcomed.promise, end()]);
  return { at, refused, ms: performance.now() - at, connection };
}

/** The beads of a player, to compare them before and after a refusal. */
export async function readBeads(ask: Ask, cookie: string): Promise<number> {
  const answer = await ask({ path: "/wallet", schema: walletSchema, cookie });
  if (answer.outcome !== "answered") throw new Error(`The wallet answered ${answer.code}`);
  return answer.value.beads;
}

interface GuestsOptions extends Pick<DemoOptions, "web" | "gameServer"> {
  /** One game for each guest. */
  readonly games: readonly GameLoad[];
  readonly arrivalMs: number;
  readonly retryMs: number;
}

/** Guests who each try to hold a demo, and ask again when they are refused or when it is over. */
export function holdDemos({ games, arrivalMs, retryMs, ...addresses }: GuestsOptions): {
  /** Everybody leaves. Gives every attempt. */
  readonly stop: () => Promise<readonly Demo[]>;
} {
  const leaving = new AbortController();
  const { signal } = leaving;
  const demos: Demo[] = [];
  const wait = async (ms: number): Promise<void> => {
    await sleep(ms, undefined, { signal }).catch(() => {});
  };
  const live = async (game: GameLoad, guest: number): Promise<void> => {
    await wait((arrivalMs * guest) / games.length);
    // Each step has to wait for the one before.
    /* oxlint-disable no-await-in-loop */
    while (!signal.aborted) {
      const demo = await openDemo({ ...addresses, guest, game });
      demos.push(demo);
      const leave = demo.connection.cut;
      signal.addEventListener("abort", leave);
      if (signal.aborted) leave();
      await demo.connection.closed;
      signal.removeEventListener("abort", leave);
      if (demo.refused !== undefined) await wait(retryMs);
    }
    /* oxlint-enable no-await-in-loop */
  };
  const lives = games.map(live);
  return {
    stop: async () => {
      leaving.abort();
      await Promise.all(lives);
      return demos;
    },
  };
}
