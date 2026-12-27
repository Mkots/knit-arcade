import { GAME_PLACES, seasonIdSchema } from "@knit-arcade/contracts";
import { Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readLocale } from "../../requests.ts";
import type { LeaderboardsOptions } from "./dependencies.ts";
import { readGameRanking } from "./game-scores.ts";
import type { Projector } from "./projector.ts";
import { readSeason } from "./read-season.ts";

const limitSchema = z.coerce.number().int().min(1).max(GAME_PLACES).default(GAME_PLACES);

/** Everybody may read the rankings. No answer names an account, and only a player gets their own place. */
// [impl:leaderboards/fr-002#1]
// [impl:leaderboards/fr-014#1]
export function createRankingRoutes(
  options: LeaderboardsOptions,
  projector: Pick<Projector, "read">,
): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();

  routes.get("/leaderboards/season", async (context) => {
    const season = seasonIdSchema.optional().safeParse(context.req.query("season"));
    if (!season.success) return context.notFound();
    const ranking = await readSeason(options, projector, {
      seasonId: season.data,
      reader: context.get("player")?.accountId,
      locale: readLocale(context),
    });
    return ranking === undefined ? context.notFound() : context.json(ranking);
  });

  routes.get("/leaderboards/games/:gameId", async (context) => {
    const limit = limitSchema.safeParse(context.req.query("limit"));
    if (!limit.success) {
      throw new Refusal(400, "invalid_request", `\`limit\` must be from 1 to ${GAME_PLACES}`);
    }
    const ranking = await readGameRanking(options, {
      gameId: context.req.param("gameId"),
      limit: limit.data,
      reader: context.get("player")?.accountId,
      locale: readLocale(context),
    });
    return ranking === undefined ? context.notFound() : context.json(ranking);
  });

  return routes;
}
