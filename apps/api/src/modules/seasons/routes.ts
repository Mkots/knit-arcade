import {
  LOCALES,
  type SeasonAnswer,
  seasonIdSchema,
  type SeasonResults,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { seasonBefore } from "./calendar.ts";
import { definitionOf, runningSeason } from "./definition.ts";
import { multiplierOfLevel } from "./multiplier-of-level.ts";
import { readPastSeasons } from "./past-seasons.ts";
import { seasonState } from "./results.ts";

interface SeasonDependencies {
  readonly database: Database;
  readonly clock: () => Date;
}

type Locale = (typeof LOCALES)[number];
type Texts = { readonly en: string } & { readonly [L in Locale]?: string };

/** An unknown language counts as English. */
const localeSchema = z.enum(LOCALES).catch("en");
const beforeSchema = seasonIdSchema.optional();

export function createSeasonRoutes({ database, clock }: SeasonDependencies): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();

  routes.get("/season", async (context) => {
    const locale = localeSchema.parse(context.req.query("locale"));
    return context.json(await describeRunning(database, clock(), locale));
  });

  // [impl:seasons/fr-019#1]
  routes.get("/season/results", async (context) => {
    const player = context.get("player");
    if (player === undefined) {
      throw new Refusal(401, "sign_in_required", "Sign in to read past seasons");
    }
    const before = beforeSchema.safeParse(context.req.query("before"));
    if (!before.success) {
      throw new Refusal(400, "invalid_request", "`before` must be a season");
    }
    const locale = localeSchema.parse(context.req.query("locale"));
    const { seasons, nextBefore } = await readPastSeasons(database, player.accountId, before.data);
    const results = seasons.map(({ seasonId, name, level, xp, place }) => ({
      seasonId,
      name: chooseText(name, locale),
      level,
      xp,
      place,
      nextMultiplier: multiplierOfLevel(level),
    }));
    return context.json({ results, nextBefore } satisfies SeasonResults);
  });

  return routes;
}

async function describeRunning(
  database: Database,
  now: Date,
  locale: Locale,
): Promise<SeasonAnswer> {
  return database.transaction().execute(async (tx) => {
    const { id, name, description, theme, startsAt, endsAt } = await runningSeason(tx, now);
    const previousId = seasonBefore(id);
    const state = await seasonState(tx, previousId, now);
    const previous = state && {
      id: previousId,
      name: chooseText((await definitionOf(tx, previousId)).name, locale),
      // It has ended, so it can only be one of two.
      state: state === "finalized" ? state : ("closing" as const),
    };
    return {
      now: now.toISOString(),
      season: {
        id,
        name: chooseText(name, locale),
        description: chooseText(description, locale),
        theme,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      },
      previous: previous ?? null,
    };
  });
}

function chooseText(texts: Texts | null, locale: Locale): string | null {
  return texts === null ? null : (texts[locale] ?? texts.en);
}
