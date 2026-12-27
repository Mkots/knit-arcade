import { randomUUID } from "node:crypto";

import type { DefinitionKind } from "@knit-arcade/api/administration";
import { createCatalogKinds, createGameCatalog } from "@knit-arcade/api/game-catalog";
import { createGameStorageRoutes, savedGamesParticipant } from "@knit-arcade/api/game-storage";
import { createWallet } from "@knit-arcade/api/wallet";
import { savedAnswerSchema, savedGameListSchema } from "@knit-arcade/contracts";
import { savedDocumentSchema } from "@knit-arcade/game-protocol";
import { pino } from "pino";
import { expect } from "vitest";

import { describeGame, GAME_ORIGIN, PLATFORM_ORIGIN } from "./game-catalog-support.ts";
import {
  createEmail,
  PASSWORD,
  readCode,
  registerPlayer,
  signIn,
  startIdentity,
  startStores,
} from "./identity/start-identity.ts";

const origins = { trusted: [GAME_ORIGIN], platform: PLATFORM_ORIGIN };
const CAPABILITIES = ["diagnostics", "play", "storage"];

interface SaveRequest {
  readonly document: unknown;
  readonly formatVersion?: number;
  readonly expectedRevision?: number;
}

/** One browser of a player. */
export interface Browser {
  readonly email: string;
  readonly token: string;
}

const doNothing = (_accountId: string): Promise<void> => Promise.resolve();

/** The saved games with the real accounts, wallets and games, and two games that may save: `yarn` and `buttons`. */
export async function startGameStorage() {
  const stores = await startStores();
  const now = { read: () => new Date("2027-01-04T18:00:00.000Z") };
  const clock = () => now.read();
  const wallet = createWallet({ clock, names: {} });
  let duringDeletion = doNothing;
  const platform = await startIdentity({
    stores,
    participants: [
      wallet.walletParticipant,
      { name: "test", closeAccount: (_tx, accountId) => duringDeletion(accountId) },
      savedGamesParticipant,
    ],
    createRoutes: ({ database, clock: time, accounts }) => {
      const catalog = createGameCatalog({
        database,
        logger: pino({ level: "silent" }),
        clock: time,
        origins,
        mediaUrl: "https://assets.example/media",
      });
      return [
        catalog.routes,
        createGameStorageRoutes({
          database,
          clock: time,
          gameTitles: (tx, gameIds) => catalog.gameTitles(tx, gameIds),
          requireActiveAccount: (tx, accountId) => accounts.requireActiveAccount(tx, accountId),
        }),
      ];
    },
  });
  now.read = platform.now;
  const { database, send } = platform;

  const kinds = createCatalogKinds({ clock, origins });
  const publish = async (
    name: DefinitionKind["kind"],
    id: string,
    version: number,
    document: object,
  ) => {
    const kind = kinds.find((candidate) => candidate.kind === name);
    if (kind === undefined) throw new Error(`The catalog does not accept the kind ${name}`);
    const applied = await database
      .transaction()
      .execute((tx) =>
        kind.applyDefinition(tx, { kind: name, id, version, document, actor: null }),
      );
    if (applied.status !== "accepted") throw new Error(`${name}: ${JSON.stringify(applied)}`);
  };
  /** Publishes a game, and returns a function that changes it. */
  const addGame = async (gameId: string, change: Parameters<typeof describeGame>[1] = {}) => {
    const id = randomUUID();
    const first = { capabilities: CAPABILITIES, ...change };
    let version = 1;
    await publish("game", id, version, describeGame(gameId, first));
    return (next: typeof change) =>
      publish("game", id, ++version, describeGame(gameId, { ...first, ...next }));
  };
  await publish("game-category", randomUUID(), 1, {
    categoryId: "arcade",
    name: { en: "Arcade" },
    position: 10,
  });
  await addGame("yarn");
  await addGame("buttons");

  const save = (
    { token }: Browser,
    { document, formatVersion = 1, expectedRevision = 0 }: SaveRequest,
    gameId = "yarn",
  ) =>
    send("PUT", `/v1/game-storage/${gameId}`, {
      token,
      body: { document, formatVersion, expectedRevision },
    });

  return {
    ...platform,
    addGame,
    /** Calls this for the account of each deletion, before the saved games are deleted. */
    setDuringDeletion: (run: typeof duringDeletion) => {
      duringDeletion = run;
    },
    createPlayer: (): Promise<Browser> => registerPlayer(platform, createEmail()),
    /** The same player on another device. */
    openElsewhere: async ({ email }: Browser): Promise<Browser> => {
      const { token } = await signIn(platform, email, PASSWORD);
      if (token === undefined) throw new Error("The second sign-in was refused");
      return { email, token };
    },
    save,
    /** Saves, and expects the success. Returns the new revision. */
    saveWell: async (...request: Parameters<typeof save>): Promise<number> => {
      const answer = await save(...request);
      expect(answer).toMatchObject({ status: 200 });
      return savedAnswerSchema.parse(answer.body).revision;
    },
    load: async ({ token }: Browser, gameId = "yarn") => {
      const { status, body } = await send("GET", `/v1/game-storage/${gameId}`, { token });
      expect(status).toBe(200);
      return savedDocumentSchema.parse(body);
    },
    list: async ({ token }: Browser) => {
      const { status, body } = await send("GET", "/v1/game-storage", { token });
      expect(status).toBe(200);
      return savedGameListSchema.parse(body).savedGames;
    },
    remove: ({ token }: Browser, gameId = "yarn") =>
      send("DELETE", `/v1/game-storage/${gameId}`, { token }),
    [Symbol.asyncDispose]: async () => {
      await platform[Symbol.asyncDispose]();
      await stores[Symbol.asyncDispose]();
    },
  };
}

type Answer = Awaited<ReturnType<Awaited<ReturnType<typeof startIdentity>>["send"]>>;

/** Status and code of a refusal. */
export const describeRefusal = (answer: Answer): [number, string] => [
  answer.status,
  readCode(answer),
];

export const NOTHING = { revision: 0, formatVersion: null, document: null, savedAt: null };

/** An object with exactly this many bytes as JSON. */
export const fill = (bytes: number): object => ({ a: "x".repeat(bytes - '{"a":""}'.length) });

/** An object with this many levels. */
export function nest(levels: number): object {
  return levels === 1 ? {} : { inner: nest(levels - 1) };
}
