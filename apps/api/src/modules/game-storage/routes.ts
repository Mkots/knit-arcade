import { LOCALES, type SavedAnswer, type SavedGameList } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import type { SavedDocument } from "@knit-arcade/game-protocol";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { requirePlayer } from "../../requests.ts";
import { deleteDocument } from "./delete.ts";
import { requireSavingGame } from "./games.ts";
import { listDocuments } from "./list.ts";
import { describeDocument, readStored } from "./load.ts";
import { createSaveRate } from "./save-rate.ts";
import { invalid, type SaveDependencies, saveDocument, tooLarge } from "./save.ts";

export interface GameStorageOptions extends Omit<SaveDependencies, "rate"> {
  readonly database: Database;
}

/** White space and escapes do not count for the limit of a document. */
const MAX_BODY_BYTES = 128 * 1024;

/** An unknown language is answered like none. */
const localeSchema = z.enum(LOCALES).catch(LOCALES[0]);

/**
 * The saved games of the signed-in player. A document comes in and goes out, and nothing else of the platform hears about it: it is
 * in no answer to anybody else, in no message of a log or an error, and changes nothing of value.
 */
// [impl:game-storage/fr-010#1]
// [impl:game-storage/fr-012#1]
export function createGameStorageRoutes(options: GameStorageOptions): Hono<ApiEnvironment> {
  const { database, clock, gameTitles } = options;
  const dependencies: SaveDependencies = { ...options, rate: createSaveRate(clock) };
  const routes = new Hono<ApiEnvironment>();

  routes.get("/game-storage", async (context) => {
    const { accountId } = requirePlayer(context);
    const locale = localeSchema.parse(context.req.query("locale"));
    const list = await database
      .transaction()
      .execute((tx) => listDocuments(tx, gameTitles, { accountId, locale }));
    return context.json(list satisfies SavedGameList);
  });

  routes.get("/game-storage/:gameId", async (context) => {
    const { accountId } = requirePlayer(context);
    const gameId = context.req.param("gameId");
    const stored = await database.transaction().execute(async (tx) => {
      await requireSavingGame(tx, gameTitles, gameId);
      return readStored(tx, accountId, gameId);
    });
    return context.json(describeDocument(stored) satisfies SavedDocument);
  });

  routes.put("/game-storage/:gameId", onlyPlayers, limitBody, async (context) => {
    const { accountId } = requirePlayer(context);
    const gameId = context.req.param("gameId");
    const body = parseJson(await context.req.text());
    const saved = await database
      .transaction()
      .execute((tx) => saveDocument(tx, dependencies, { accountId, gameId, body }));
    return context.json(saved satisfies SavedAnswer);
  });

  routes.delete("/game-storage/:gameId", async (context) => {
    const { accountId } = requirePlayer(context);
    const gameId = context.req.param("gameId");
    await database
      .transaction()
      .execute((tx) => deleteDocument(tx, dependencies, { accountId, gameId }));
    return context.body(null, 204);
  });

  return routes;
}

/** Before anything of the body is read. */
const onlyPlayers = createMiddleware<ApiEnvironment>(async (context, next) => {
  requirePlayer(context);
  await next();
});

const limitBody = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: () => {
    throw tooLarge();
  },
});

/** The message of the parser would repeat a part of the text. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw invalid("The body is not valid JSON");
  }
}
