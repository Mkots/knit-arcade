import { randomUUID } from "node:crypto";

import { createGameCatalog } from "@knit-arcade/api/game-catalog";
import type { GameDocument } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { pino } from "pino";

import { describeGame, GAME_ORIGIN, PLATFORM_ORIGIN } from "../game-catalog-support.ts";

export const GAME_ID = "meteor-rush";

type Change = Partial<Omit<GameDocument, "gameId">>;

/** The catalog of games, which takes its documents from the test instead of the CMS. */
export function createCatalog(database: Database, clock: () => Date) {
  const catalog = createGameCatalog({
    database,
    clock,
    logger: pino({ level: "silent" }),
    origins: { trusted: [GAME_ORIGIN], platform: PLATFORM_ORIGIN },
    mediaUrl: "https://assets.example/media",
  });
  const known = new Map<string, { readonly id: string; readonly version: number }>();

  const publish = async (name: "game" | "game-category", identifier: string, document: object) => {
    const kind = catalog.kinds.find((candidate) => candidate.kind === name);
    if (kind === undefined) throw new Error(`The catalog does not accept the kind ${name}`);
    const { id, version } = known.get(identifier) ?? { id: randomUUID(), version: 0 };
    const definition = { kind: name, id, version: version + 1, document, actor: null };
    const answer = await database
      .transaction()
      .execute((tx) => kind.applyDefinition(tx, definition));
    if (answer.status !== "accepted") throw new Error(`${identifier} was refused`);
    known.set(identifier, { id, version: version + 1 });
  };

  /** Publishes a game, or a new version of one. */
  const publishGame = async (gameId: string, change: Change = {}): Promise<void> => {
    const limits = { maxScore: 100_000, minDurationSeconds: 5 };
    await publish("game", gameId, describeGame(gameId, { ...limits, ...change }));
  };
  return {
    catalog,
    publishGame,
    /** The games that every test finds. */
    prepare: async (): Promise<void> => {
      await publish("game-category", "arcade", {
        categoryId: "arcade",
        name: { en: "Arcade" },
        position: 1,
      });
      await publishGame(GAME_ID);
    },
  };
}
