import { randomUUID } from "node:crypto";
import { glob, readFile } from "node:fs/promises";

import { questsSchema, startedGameSessionSchema } from "@knit-arcade/contracts";

import {
  createEmail,
  createNetwork,
  findAccountId,
  PASSWORD,
  startIdentity,
} from "./identity/start-identity.ts";
import type { Arcade } from "./properties/arcade.ts";

/** How many requests arrive at the same moment. */
export const REQUESTS = 20;
const DAY_MS = 24 * 3600 * 1000;
const MODULES = new URL("../../../apps/api/src/modules/", import.meta.url);

interface Answer {
  readonly status: number;
  readonly body: unknown;
}

/** One player, and one thing that this player can ask for. */
interface Wish extends Partial<AsyncDisposable> {
  readonly send: (key: string) => Promise<Answer>;
  /** After at least one request had its effect. */
  readonly findPlayer: () => Promise<string>;
}

interface Operation {
  readonly name: string;
  readonly route: string;
  readonly prepare: (arcade: Arcade) => Promise<Wish>;
  /** What one success adds to the ledger, the oldest first. */
  readonly kinds: readonly string[];
  /** How many of the requests with different keys have an effect. */
  readonly successes: number;
  /** Why the others fail. Without it, they are told what the first one did. */
  readonly refusal?: string;
}

/** What a player of the arcade asks for with one request. */
const ask = (arcade: Arcade, player: string, path: string, body: object = {}): Wish => ({
  send: (key) => arcade.request("POST", `/v1/${path}`, { player, key, body }),
  findPlayer: () => Promise.resolve(player),
});

/** A player who has these stitches beside the beads. */
async function createSaver(arcade: Arcade, stitches: number): Promise<string> {
  const player = await arcade.createPlayer();
  await arcade.adjust(player, "stitches", stitches, randomUUID());
  return player;
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** Every operation of a player that moves value, or decides about it. The test compares the list with the routes that demand a key. */
export const OPERATIONS: readonly Operation[] = [
  {
    name: "a registration",
    route: "POST /v1/auth/register",
    prepare: async (arcade) => {
      const { stores, participants } = arcade;
      const identity = await startIdentity({ stores, participants });
      const email = createEmail();
      const body = { email, password: PASSWORD };
      return {
        send: (key) =>
          identity.send("POST", "/v1/auth/register", { key, body, network: createNetwork() }),
        findPlayer: () => findAccountId(arcade.database, email),
        [Symbol.asyncDispose]: () => identity[Symbol.asyncDispose](),
      };
    },
    kinds: ["starting_grant"],
    successes: 1,
    refusal: "email_taken",
  },
  {
    name: "a session with a stake",
    route: "POST /v1/game-sessions",
    prepare: async (arcade) => {
      const player = await arcade.createPlayer();
      const body = { gameId: "meteor-rush", stake: 50, tournamentId: null };
      return ask(arcade, player, "game-sessions", body);
    },
    kinds: ["session_stake"],
    successes: 1,
    refusal: "session_open",
  },
  {
    name: "a continue",
    route: "POST /v1/game-sessions/:id/continues",
    prepare: async (arcade) => {
      const { player, id, server } = await arcade.startPlaying();
      await server.askForOffer(1);
      return ask(arcade, player, `game-sessions/${id}/continues`, { number: 1 });
    },
    kinds: ["session_continue"],
    successes: 1,
    refusal: "no_offer",
  },
  {
    name: "a cancelled session",
    route: "POST /v1/game-sessions/:id/cancel",
    prepare: async (arcade) => {
      const player = await arcade.createPlayer();
      const { body } = await arcade.ask(player);
      const { session } = startedGameSessionSchema.parse(body);
      return ask(arcade, player, `game-sessions/${session.id}/cancel`);
    },
    kinds: ["session_refund"],
    successes: 1,
    refusal: "not_cancellable",
  },
  {
    name: "a refill",
    route: "POST /v1/wallet/refill",
    prepare: async (arcade) => {
      const player = await arcade.createPlayer();
      await arcade.adjust(player, "beads", -950, randomUUID());
      return ask(arcade, player, "wallet/refill");
    },
    kinds: ["daily_refill"],
    successes: 1,
    refusal: "refill_used_today",
  },
  {
    name: "an exchange",
    route: "POST /v1/exchange",
    prepare: async (arcade) =>
      ask(arcade, await createSaver(arcade, 4500), "exchange", { stitches: 1000, beads: 50 }),
    kinds: ["exchange", "exchange"],
    successes: 4,
    refusal: "insufficient_balance",
  },
  {
    name: "a purchase",
    route: "POST /v1/shop/:itemId/purchase",
    prepare: async (arcade) =>
      ask(arcade, await createSaver(arcade, 9000), `shop/${arcade.items[0]}/purchase`, {
        price: 1500,
      }),
    kinds: ["shop_purchase"],
    successes: 1,
    refusal: "already_owned",
  },
  {
    name: "a day of the calendar",
    route: "POST /v1/calendar/:day/claim",
    prepare: async (arcade) => {
      const today = dayOf(arcade.clock().getTime());
      return ask(arcade, await arcade.createPlayer(), `calendar/${today}/claim`);
    },
    kinds: ["reward_bundle"],
    successes: 1,
    refusal: "already_received",
  },
  {
    name: "a day that is bought back",
    route: "POST /v1/calendar/:day/buy-back",
    prepare: async (arcade) => {
      const player = await createSaver(arcade, 9000);
      const missed = dayOf(arcade.clock().getTime());
      arcade.clock.moveBy(DAY_MS);
      return ask(arcade, player, `calendar/${missed}/buy-back`);
    },
    kinds: ["calendar_buyback", "reward_bundle"],
    successes: 1,
    refusal: "already_received",
  },
  {
    name: "an entry of a tournament",
    route: "POST /v1/tournaments/:id/entry",
    prepare: async (arcade) => {
      const player = await arcade.createPlayer();
      const id = await arcade.openTournament(100, 1);
      return ask(arcade, player, `tournaments/${id}/entry`, { confirmedEntryBeads: 100 });
    },
    kinds: ["tournament_entry"],
    successes: 1,
  },
  {
    name: "another quest",
    route: "POST /v1/quests/:id/replace",
    prepare: async (arcade) => {
      const player = await arcade.createPlayer();
      const { body } = await arcade.request("GET", "/v1/quests", { player });
      const [quest] = questsSchema.parse(body).quests;
      return ask(arcade, player, `quests/${quest?.id}/replace`);
    },
    kinds: [],
    successes: 1,
    refusal: "not_found",
  },
];

/** Sends the same request so many times before any of them has an answer. */
// [impl:platform-quality/fr-005#1]
export const sendTogether = (wish: Wish, chooseKey: () => string): Promise<Answer[]> =>
  Promise.all(Array.from({ length: REQUESTS }, () => wish.send(chooseKey())));

/**
 * The routes for players whose code reads the header `Idempotency-Key`, from the sources of the Platform API. So a new one is found although
 * no fixture knows its module. The commands of administrators have an own way in.
 */
export async function findRoutesWithKey(): Promise<string[]> {
  const found: string[] = [];
  for await (const path of glob("**/*.ts", { cwd: MODULES })) {
    if (path.endsWith(".test.ts") || path.startsWith("administration/")) continue;
    const source = await readFile(new URL(path, MODULES), "utf8");
    found.push(...findInSource(source));
  }
  return found.toSorted();
}

/** A route reads the key itself, or calls a function of its file that does. */
export function findInSource(source: string): string[] {
  const blocks = source.split(
    /^(?=(?:export )?(?:async )?function |(?: {2})?const \w+ = (?:async )?\(| {2}routes\.)/m,
  );
  const readers = [
    "readIdempotencyKey",
    ...blocks.flatMap((block) => {
      const [, name = ""] = /^\s*(?:export )?(?:async )?(?:function|const) (\w+)/.exec(block) ?? [];
      return name !== "" && /readIdempotencyKey\(|"idempotency-key"/.test(block) ? [name] : [];
    }),
  ];
  const reads = new RegExp(`"idempotency-key"|\\b(?:${readers.join("|")})\\(`);
  return blocks.flatMap((block) => {
    const [, method = "", path = ""] = /^ {2}routes\.(\w+)\(\s*"([^"]+)"/.exec(block) ?? [];
    return path !== "" && reads.test(block) ? [`${method.toUpperCase()} /v1${path}`] : [];
  });
}
