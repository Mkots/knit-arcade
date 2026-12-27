import { Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readLocale, requirePlayer } from "../../requests.ts";
import type { AchievementsOptions } from "./dependencies.ts";
import { listAchievements } from "./list-achievements.ts";

const questionSchema = z.object({
  gameId: z.string().min(1).max(100).optional(),
  gameSessionId: z.uuid().toLowerCase().optional(),
});

/** What a browser may ask about achievements. A guest gets them without any progress. */
export function createAchievementRoutes(options: AchievementsOptions): Hono<ApiEnvironment> {
  const { database, clock } = options;
  const routes = new Hono<ApiEnvironment>();

  // [impl:achievements/fr-017#1]
  routes.get("/achievements", async (context) => {
    const question = questionSchema.safeParse(context.req.query());
    if (!question.success) {
      throw new Refusal(400, "invalid_request", "A parameter has the wrong form");
    }
    if (question.data.gameSessionId !== undefined) requirePlayer(context);
    const list = await database
      .transaction()
      // A tier that is unlocked during the answer would contradict its value.
      .setIsolationLevel("repeatable read")
      .setAccessMode("read only")
      .execute((tx) =>
        listAchievements(tx, options, {
          accountId: context.get("player")?.accountId,
          locale: readLocale(context),
          now: clock(),
          ...question.data,
        }),
      );
    return context.json(list);
  });

  return routes;
}
