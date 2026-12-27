import { gameCategoryDocumentSchema } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";
import type { Logger } from "pino";

import type { ApiEnvironment } from "../../environment.ts";
import { createPermanentKind, type DefinitionKind } from "../administration/index.ts";
import { applyCategory } from "./apply-category.ts";
import { applyGame } from "./apply-game.ts";
import { gameSchema } from "./check-game.ts";
import type { GameOrigins } from "./offered.ts";
import {
  type GameVersion,
  type PlayableGame,
  readGameVersion,
  requirePlayableGame,
} from "./playable-game.ts";
import {
  findUntrustedGames,
  type GameTitle,
  hasGame,
  type PublishedGame,
  readGameTitles,
  readPublishedGames,
} from "./read-catalog.ts";
import { createCatalogRoutes } from "./routes.ts";

export { importGame } from "./import-games.ts";
export type { GameTitle, GameVersion, PlayableGame, PublishedGame };

interface GameCatalogOptions {
  readonly database: Database;
  readonly logger: Logger;
  readonly clock: () => Date;
  readonly origins: GameOrigins;
  /** The public address in front of the path of a picture. */
  readonly mediaUrl: string;
}

/** What other modules may use. `tx` is the open transaction of the caller. */
export interface GameCatalog {
  readonly routes: Hono<ApiEnvironment>;
  /** What the CMS can publish. A game refers to a category, so categories go first. */
  readonly kinds: readonly DefinitionKind[];
  /** Holds the state of the game until the transaction ends. */
  requirePlayableGame(tx: Transaction, gameId: string): Promise<PlayableGame>;
  gameVersion(tx: Database, gameId: string, version: number): Promise<GameVersion | undefined>;
  /** Whether a definition of the game was ever accepted, whatever its state. */
  hasGame(tx: Database, gameId: string): Promise<boolean>;
  publishedGames(tx: Database): Promise<PublishedGame[]>;
  readonly gameTitles: (
    tx: Database,
    gameIds: readonly string[],
  ) => Promise<ReadonlyMap<string, GameTitle>>;
  /** Tells the operator about published games that nobody sees. */
  warnAboutUntrustedGames(): Promise<void>;
}

/** The games and categories of the arcade: who may be found, who may be started, and what the CMS may change. */
export function createGameCatalog(options: GameCatalogOptions): GameCatalog {
  const { database, logger, clock, origins, mediaUrl } = options;
  return {
    routes: createCatalogRoutes(database, { origins, mediaUrl }),
    kinds: createCatalogKinds({ clock, origins }),
    requirePlayableGame: (tx, gameId) => requirePlayableGame(tx, gameId, origins),
    gameVersion: (tx, gameId, version) => readGameVersion(tx, { gameId, version }, origins),
    hasGame,
    publishedGames: (tx) => readPublishedGames(tx, origins),
    gameTitles: (tx, gameIds) => readGameTitles(tx, gameIds, origins),
    warnAboutUntrustedGames: async () => {
      try {
        for (const gameId of await findUntrustedGames(database, origins)) {
          logger.warn({ gameId }, "published game not trusted");
        }
      } catch (error) {
        logger.warn({ err: error }, "the origins of the games were not checked");
      }
    },
  };
}

/** The kinds of documents that this module accepts. They only use the transaction that they get. */
export function createCatalogKinds({
  clock,
  origins,
}: Pick<GameCatalogOptions, "clock" | "origins">): readonly DefinitionKind[] {
  return [
    createPermanentKind({
      kind: "game-category",
      schema: gameCategoryDocumentSchema,
      apply: (tx, definition) => applyCategory(tx, definition, { clock }),
    }),
    createPermanentKind({
      kind: "game",
      schema: gameSchema,
      apply: (tx, definition) => applyGame(tx, definition, { clock, origins }),
    }),
  ];
}
