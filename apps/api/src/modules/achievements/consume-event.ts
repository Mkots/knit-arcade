import {
  type DomainEvent,
  gameSessionSettledSchema,
  levelReachedSchema,
  tournamentFinalizedSchema,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { settledSessionAt } from "../game-sessions/index.ts";
import { type EventConsumer, storedAt } from "../outbox/index.ts";
import type { AchievementsOptions } from "./dependencies.ts";
import { advance, type Advance, bundleOfTier, type Cause, TIER_REWARDS } from "./rules.ts";
import { readAchievements, readProgress, storeAdvance } from "./store.ts";

type ConsumerOptions = Pick<
  AchievementsOptions,
  "logger" | "lockAccount" | "grantBundle" | "awardXp"
>;

const readRanked = ({ payload }: DomainEvent) => tournamentFinalizedSchema.parse(payload).ranked;

/**
 * Counts settled sessions, reached levels and finalized tournaments, in one transaction for each event and account. A refund, a demo and a
 * cancelled tournament have no such event.
 */
// [impl:achievements/fr-003#1]
export function createAchievementConsumer(options: ConsumerOptions): EventConsumer {
  const { logger, lockAccount } = options;
  return {
    name: "achievements",
    events: ["game_session.settled", "level.reached", "tournament.finalized"],
    accountsOf: (event) => readRanked(event).map(({ accountId }) => accountId),
    handle: async (tx, event, accountId) => {
      if (accountId === null) throw new Error("An achievement belongs to a player");
      // Everything about the progress of a player follows each other from here on.
      if ((await lockAccount(tx, accountId)) === "closed") return undefined;
      const cause = await readCause(tx, event, accountId);
      const progress = await readProgress(tx, accountId);
      const advances = advance(progress, await readAchievements(tx), cause);
      if (advances.length === 0) return undefined;
      await countCause(tx, options, { accountId, event, advances });
      const unlocked = advances.flatMap(({ achievementId, periodKey, tiers }) =>
        tiers.map((tier) => ({ achievementId, periodKey, tier })),
      );
      return () => {
        for (const each of unlocked) logger.info({ ...each, eventId: event.id }, "tier unlocked");
        return Promise.resolve();
      };
    },
  };
}

async function readCause(tx: Transaction, event: DomainEvent, accountId: string): Promise<Cause> {
  const { occurredAt, name, payload } = event;
  const times = { occurredAt, recordedAt: await storedAt(tx, event.id) };
  if (name === "game_session.settled") {
    const { gameId, performance } = gameSessionSettledSchema.parse(payload);
    return { kind: "session", gameId, performance, ...times };
  }
  if (name === "level.reached") {
    return { kind: "level", level: levelReachedSchema.parse(payload).level, ...times };
  }
  const entry = readRanked(event).find((each) => each.accountId === accountId);
  if (entry === undefined) throw new Error("A player without a place got a delivery");
  return { kind: "tournament", place: entry.place, ...times };
}

interface Counted {
  readonly accountId: string;
  readonly event: DomainEvent;
  readonly advances: readonly Advance[];
}

/** Grants the rewards and stores the progress. An error undoes both, and the event is delivered again. */
// [impl:achievements/fr-009#1]
async function countCause(
  tx: Transaction,
  { grantBundle, awardXp }: ConsumerOptions,
  { accountId, event: { name, occurredAt }, advances }: Counted,
): Promise<void> {
  // A level names only the kind of its source. A session that led to it, on whatever way, was charged at the instant of the cause.
  const gameSessionId =
    name === "tournament.finalized" ? null : await settledSessionAt(tx, accountId, occurredAt);
  for (const each of advances) {
    const { achievementId, periodKey, tiers } = each;
    /* oxlint-disable eslint/no-await-in-loop -- one transaction has one connection */
    for (const tier of tiers) {
      const key = `${achievementId}:${periodKey}:${tier}`;
      await grantBundle(tx, {
        accountId,
        source: "achievement",
        sourceKey: key,
        bundle: bundleOfTier(tier),
        occurredAt,
      });
      await awardXp(tx, {
        accountId,
        source: "achievement_tier",
        sourceId: key,
        baseXp: TIER_REWARDS[tier].xp,
        occurredAt,
      });
    }
    await storeAdvance(tx, each, { accountId, occurredAt, gameSessionId });
    /* oxlint-enable eslint/no-await-in-loop */
  }
}
