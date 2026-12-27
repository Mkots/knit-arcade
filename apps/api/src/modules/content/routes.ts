import type { LobbyContent, Preview, Site } from "@knit-arcade/contracts";
import { pageDocumentSchema } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { Hono } from "hono";
import type { Logger } from "pino";

import type { ApiEnvironment, Player } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readLocale } from "../../requests.ts";
import { readPreview } from "./previews.ts";
import { readLobby } from "./read-lobby.ts";
import { readPage } from "./read-page.ts";
import { type ReadSeason, readSite } from "./read-site.ts";
import type { LobbyVisitor } from "./select-content.ts";
import type { TargetSources } from "./targets.ts";

/** The level of a player in the season of an instant. */
export type ReadLevel = (tx: Transaction, accountId: string, instant: Date) => Promise<number>;

export interface ContentRoutesOptions extends TargetSources {
  readonly database: Database;
  readonly logger: Logger;
  readonly clock: () => Date;
  readonly mediaUrl: string;
  readonly readLevel: ReadLevel;
  readonly runningSeason: ReadSeason;
}

/** What visitors may read. Nothing here changes anything. */
export function createContentRoutes(options: ContentRoutesOptions): Hono<ApiEnvironment> {
  const { database, clock } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/lobby", async (context) => {
    const instant = clock();
    const visitor = await describeVisitor(options, context.get("player"), {
      instant,
      requestId: context.get("requestId"),
    });
    const question = { visitor, locale: readLocale(context), instant };
    const lobby = await database.transaction().execute((tx) => readLobby(tx, question, options));
    return context.json(lobby satisfies LobbyContent);
  });

  routes.get("/pages/:slug", async (context) => {
    const slug = pageDocumentSchema.shape.slug.safeParse(context.req.param("slug"));
    if (!slug.success) {
      throw new Refusal(400, "invalid_request", "No page can have this address");
    }
    const question = { slug: slug.data, locale: readLocale(context) };
    const page = await database.transaction().execute((tx) => readPage(tx, question, options));
    return page === undefined ? context.notFound() : context.json(page);
  });

  routes.get("/site", async (context) => {
    const question = { locale: readLocale(context), instant: clock() };
    const site = await database.transaction().execute((tx) => readSite(tx, question, options));
    return context.json(site satisfies Site);
  });

  // The token is in a header, because the path of a request is logged.
  routes.get("/preview", async (context) => {
    const token = context.req.header("x-preview-token");
    if (token === undefined) return context.notFound();
    const question = { token, locale: readLocale(context), instant: clock() };
    const preview = await database
      .transaction()
      .execute((tx) => readPreview(tx, question, options));
    if (preview === undefined) return context.notFound();
    return context.json(preview satisfies Preview);
  });

  return routes;
}

async function describeVisitor(
  { database, logger, readLevel }: ContentRoutesOptions,
  player: Player | undefined,
  { instant, requestId }: { readonly instant: Date; readonly requestId: string },
): Promise<LobbyVisitor> {
  if (player === undefined) return { kind: "guest" };
  try {
    // In a transaction of its own, so that a failure costs nothing but the level.
    const level = await database
      .transaction()
      .execute((tx) => readLevel(tx, player.accountId, instant));
    return { kind: "player", level };
  } catch (error) {
    logger.warn({ requestId, err: error }, "the level for the lobby was not read");
    return { kind: "player", level: undefined };
  }
}
