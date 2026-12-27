import type { Database } from "@knit-arcade/database";
import { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import { readLocale } from "../../requests.ts";
import { type Presentation, readCatalog } from "./read-catalog.ts";
import { readGame } from "./read-game.ts";

/** Both requests change nothing, and are the same for everybody. */
export function createCatalogRoutes(
  database: Database,
  presentation: Presentation,
): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();
  routes.get("/games", async (context) =>
    context.json(await readCatalog(database, readLocale(context), presentation)),
  );
  routes.get("/games/:gameId", async (context) => {
    const question = { gameId: context.req.param("gameId"), locale: readLocale(context) };
    const answer = await readGame(database, question, presentation);
    return answer === undefined ? context.notFound() : context.json(answer);
  });
  return routes;
}
