import {
  type AchievementDocument,
  achievementDocumentSchema,
  type Reason,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import type { Logger } from "pino";
import { z } from "zod";

import {
  type Applied,
  type Definition,
  type DefinitionKind,
  parseDocument,
} from "../administration/index.ts";
import type { GameCatalog } from "../game-catalog/index.ts";
import { createFirstSet } from "./first-set.ts";
import { checkLimits } from "./limits.ts";
import { readAchievements, type StoredAchievement } from "./store.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_WINDOW_DAYS = 31;
/** February has no more. */
const MAX_DAYS_IN_SEASON = 28;

const FIXED = ["metric", "gameId", "minimumPerformance", "period", "thresholds"] as const;

/** The form is checked by the module itself, so that one answer names wrong fields and broken rules together. */
const anyDocumentSchema = z.record(z.string(), z.json());
type AnyDocument = z.infer<typeof anyDocumentSchema>;

const { metric, gameId, minimumPerformance, period, thresholds } = achievementDocumentSchema.shape;
const { bronze, silver, gold } = thresholds.shape;

/** The fields that rules look at. One that has a wrong form is missing here, and the form says why. */
const ruledSchema = z.object({
  metric: metric.optional().catch(undefined),
  gameId: gameId.catch(null),
  minimumPerformance: minimumPerformance.catch(null),
  period: period.optional().catch(undefined),
  thresholds: z
    .object({
      bronze: bronze.optional().catch(undefined),
      silver: silver.optional().catch(undefined),
      gold: gold.optional().catch(undefined),
    })
    .catch({}),
});
type RuledFields = z.infer<typeof ruledSchema>;

interface KindOptions {
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly games: Pick<GameCatalog, "hasGame" | "publishedGames">;
}

/** The kind `achievement`. It only uses the transaction that it gets. */
export function createAchievementKind(options: KindOptions): DefinitionKind<AnyDocument> {
  const { clock, logger } = options;
  return {
    kind: "achievement",
    schema: anyDocumentSchema,
    withdrawable: true,
    shipped: createFirstSet(clock()),
    async applyDefinition(tx, definition) {
      const applied = await applyAchievement(tx, options, definition);
      if (applied.status === "refused") {
        const reasons = applied.reasons.map(({ field, code }) => `${field} ${code}`);
        logger.info({ achievement: definition.id, reasons }, "achievement definition refused");
      }
      return applied;
    },
  };
}

/** Accepts a version as a whole, or says everything that is wrong with it. The order of versions is checked before. */
async function applyAchievement(
  tx: Transaction,
  { clock, games }: KindOptions,
  { id, version, document }: Definition<AnyDocument | null>,
): Promise<Applied> {
  // Two publications at the same moment could exceed a limit together. Whoever only reads does not wait.
  await sql`lock table platform.achievement_definition in share row exclusive mode`.execute(tx);
  const now = clock();
  const known = await readAchievements(tx);
  const before = known.find((each) => each.id === id);
  if (before !== undefined && before.withdrawnAt !== null) {
    return refuse([reason("", "not_changeable", "A withdrawn achievement never comes back")]);
  }
  if (document === null) {
    if (before === undefined) {
      return refuse([reason("", "unknown_reference", "This achievement was never accepted")]);
    }
    await withdraw(tx, { id, version, now });
    return { status: "accepted" };
  }

  const parsed = parseDocument(achievementDocumentSchema, document);
  const ruled = ruledSchema.parse(document);
  const reasons = [
    ...(parsed.status === "refused" ? parsed.reasons : []),
    ...(before === undefined
      ? [
          ...checkThresholds(ruled),
          ...checkPeriod(ruled, now),
          ...(await checkGames(tx, games, ruled)),
          ...(ruled.period === undefined ? [] : checkLimits(readPeriod(ruled.period), known, now)),
        ]
      : checkFixed(ruled, before)),
  ];
  if (parsed.status === "refused" || reasons.length > 0) return refuse(reasons);
  await store(tx, { id, version, document: parsed.document, now });
  return { status: "accepted" };
}

const reason = (field: string, code: string, message: string): Reason => ({ field, code, message });

const refuse = (reasons: readonly Reason[]): Applied => ({ status: "refused", reasons });

/** The highest value that a metric can have at all. */
const HIGHEST: Partial<Record<AchievementDocument["metric"], number>> = {
  best_performance: 1000,
  level_reached: 60,
};

// [impl:achievements/fr-010#1]
const checkThresholds = (ruled: RuledFields): Reason[] => [
  ...checkOrder(ruled.thresholds),
  ...checkHighest(ruled),
  ...checkDays(ruled),
];

const refuseTier = (tier: string, message: string): Reason =>
  reason(`thresholds.${tier}`, "out_of_range", message);

function checkOrder({ bronze: low, silver: middle, gold: high }: RuledFields["thresholds"]) {
  const reasons: Reason[] = [];
  if (low !== undefined && middle !== undefined && middle <= low) {
    reasons.push(refuseTier("silver", "Must be above the threshold of bronze"));
  }
  if (middle !== undefined && high !== undefined && high <= middle) {
    reasons.push(refuseTier("gold", "Must be above the threshold of silver"));
  }
  return reasons;
}

function checkHighest({ metric: measured, thresholds: tiers }: RuledFields): Reason[] {
  const highest = (measured && HIGHEST[measured]) ?? Infinity;
  return Object.entries(tiers)
    .filter(([, threshold]) => threshold !== undefined && threshold > highest)
    .map(([tier]) => refuseTier(tier, `Must not be above ${highest}`));
}

function checkDays({ metric: measured, period: during, thresholds: tiers }: RuledFields): Reason[] {
  const days = measured === "active_days" ? daysIn(during) : undefined;
  if (days === undefined || tiers.gold === undefined || tiers.gold <= days) return [];
  return [refuseTier("gold", `The period has only ${days} days for certain`)];
}

/** How many days a player surely has, or nothing for a period without an end. */
function daysIn(during: RuledFields["period"]): number | undefined {
  if (during?.kind === "season") return MAX_DAYS_IN_SEASON;
  if (during?.kind !== "window") return undefined;
  return (Date.parse(during.endsOn) - Date.parse(during.startsOn)) / DAY_MS;
}

function checkPeriod({ period: during }: RuledFields, now: Date): Reason[] {
  if (during?.kind !== "window") return [];
  const days = daysIn(during) ?? 0;
  if (days < 1 || days > MAX_WINDOW_DAYS) {
    const message = `Must be 1 to ${MAX_WINDOW_DAYS} days after the start`;
    return [reason("period.endsOn", "out_of_range", message)];
  }
  if (new Date(during.startsOn) > now) return [];
  return [reason("period.startsOn", "window_started", "The window has started already")];
}

async function checkGames(
  tx: Transaction,
  { hasGame, publishedGames }: KindOptions["games"],
  { metric: measured, gameId: game, minimumPerformance: minimum, thresholds: tiers }: RuledFields,
): Promise<Reason[]> {
  const reasons: Reason[] = [];
  if (game !== null) {
    if (measured !== undefined && !["settled_sessions", "best_performance"].includes(measured)) {
      const message = "This metric counts all games";
      reasons.push(reason("gameId", "not_allowed_for_metric", message));
    }
    if (!(await hasGame(tx, game))) {
      reasons.push(reason("gameId", "unknown_reference", "The catalog has no such game"));
    }
  }
  if (minimum !== null && measured !== undefined && measured !== "distinct_games") {
    const message = "Only the number of different games can have a minimum";
    reasons.push(reason("minimumPerformance", "not_allowed_for_metric", message));
  }
  if (measured === "distinct_games" && tiers.gold !== undefined) {
    const { length } = await publishedGames(tx);
    if (tiers.gold > length) {
      const message = `The arcade offers only ${length} games at the moment`;
      reasons.push(reason("thresholds.gold", "out_of_range", message));
    }
  }
  return reasons;
}

/** Players rely on the rules from the first acceptance on. */
// [impl:achievements/fr-012#1]
function checkFixed(ruled: RuledFields, before: StoredAchievement): Reason[] {
  const now = { ...ruled, period: ruled.period && readPeriod(ruled.period) };
  return FIXED.flatMap((field) => {
    // The form refuses what is missing.
    if (now[field] === undefined || describe(now[field]) === describe(before[field])) return [];
    return [reason(field, "not_changeable", "The rules of an achievement never change")];
  });
}

/** The same text for the same content, whatever the order of its fields. */
function describe(value: unknown): string {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  return JSON.stringify(Object.entries(value).toSorted(([one], [other]) => (one < other ? -1 : 1)));
}

function readPeriod(during: AchievementDocument["period"]): StoredAchievement["period"] {
  if (during.kind !== "window") return { kind: during.kind };
  const { startsOn, endsOn } = during;
  return { kind: "window", startsAt: new Date(startsOn), endsAt: new Date(endsOn) };
}

interface Version {
  readonly id: string;
  readonly version: number;
  readonly now: Date;
}

/** Tiers and rewards stay, and what was settled before still counts. */
// [impl:achievements/fr-013#1]
async function withdraw(tx: Transaction, { id, version, now }: Version): Promise<void> {
  await tx
    .updateTable("platform.achievement_definition")
    .set({ version, withdrawn_at: now, updated_at: now })
    .where("id", "=", id)
    .execute();
}

async function store(
  tx: Transaction,
  { id, version, now, document }: Version & { readonly document: AchievementDocument },
): Promise<void> {
  const during = readPeriod(document.period);
  const changeable = {
    version,
    title: JSON.stringify(document.title),
    description: JSON.stringify(document.description),
    picture: document.picture && JSON.stringify(document.picture),
    sort_order: document.sortOrder,
    updated_at: now,
  };
  await tx
    .insertInto("platform.achievement_definition")
    .values({
      id,
      ...changeable,
      ...document.thresholds,
      metric: document.metric,
      game_id: document.gameId,
      minimum_performance: document.minimumPerformance,
      period: during.kind,
      starts_at: during.kind === "window" ? during.startsAt : null,
      ends_at: during.kind === "window" ? during.endsAt : null,
      counts_from: now,
    })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(changeable))
    .execute();
}
