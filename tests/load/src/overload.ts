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

interface Demo {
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
  return { refused, ms: performance.now() - at, connection };
}

/** The beads of a player, to compare them before and after a refusal. */
export async function readBeads(ask: Ask, cookie: string): Promise<number> {
  const answer = await ask({ path: "/wallet", schema: walletSchema, cookie });
  if (answer.outcome !== "answered") throw new Error(`The wallet answered ${answer.code}`);
  return answer.value.beads;
}
