import { LOCALES } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { type Locale, type Presentation, readCatalog } from "./read-catalog.ts";
import { readGame } from "./read-game.ts";

/** An unknown language is answered like none. */
const localeSchema = z.enum(LOCALES).catch(LOCALES[0]);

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

function readLocale(context: Context<ApiEnvironment>): Locale {
  return localeSchema.parse(context.req.query("locale"));
}
