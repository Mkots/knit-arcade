import { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import { readLocale, requirePlayer } from "../../requests.ts";
import type { ProgressionOptions } from "./dependencies.ts";
import { readProgression } from "./read-progression.ts";

/** What a browser may ask about the XP and the levels of its player. */
export function createProgressionRoutes(options: ProgressionOptions): Hono<ApiEnvironment> {
  const { database, clock } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/progression", async (context) => {
    const { accountId } = requirePlayer(context);
    const question = { accountId, locale: readLocale(context), now: clock() };
    const progression = await database
      .transaction()
      // An award during the answer would let its sums contradict each other.
      .setIsolationLevel("repeatable read")
      .setAccessMode("read only")
      .execute((tx) => readProgression(tx, options, question));
    return context.json(progression);
  });

  return routes;
}
