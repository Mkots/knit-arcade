import type { SessionProgress } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { toDay } from "../../utc-day.ts";
import { PLAIN_PERMILLE } from "../daily-rewards/index.ts";
import type { SettledSession, SettlementParticipant } from "../game-sessions/index.ts";
import { itemsById } from "../shop/index.ts";
import type { AwardResult, XpCause } from "./award-xp.ts";
import { LEVEL_BEADS, type LevelReward } from "./level-rewards.ts";
import { XP_AMOUNTS } from "./xp-amounts.ts";

type Award = (tx: Transaction, cause: XpCause) => Promise<AwardResult>;

/** Awards the XP of a paid session inside of its settlement. A refund and a demo never come here. */
export function createSettlementParticipant(award: Award): SettlementParticipant {
  return {
    name: "progression",
    settle: async (tx, session): Promise<SessionProgress | null> => {
      const { accountId, gameSessionId, spend, chargedAt } = session;
      // [impl:progression/fr-001#1]
      const own = await award(tx, {
        accountId,
        source: "session",
        sourceId: gameSessionId,
        baseXp: spend,
        occurredAt: chargedAt,
      });
      if (own.status === "account_closed") return null;
      const activeDay = await awardActiveDay(tx, award, session);
      return {
        xp: own.xp,
        boosted: own.boosterPermille > PLAIN_PERMILLE,
        activeDayXp: activeDay?.xp ?? 0,
        levels: await describeLevels(tx, [...own.levels, ...(activeDay?.levels ?? [])]),
      };
    },
  };
}

/** Only for the first session of its day that is settled. */
// [impl:progression/fr-002#1]
async function awardActiveDay(
  tx: Transaction,
  award: Award,
  { accountId, chargedAt }: SettledSession,
) {
  const day = toDay(chargedAt);
  // Another session of the day has another instant, so awarding it again would be a conflict and no repetition.
  const earlier = await tx
    .selectFrom("platform.xp_award")
    .select("source_id")
    .where("account_id", "=", accountId)
    .where("source", "=", "active_day")
    .where("source_id", "=", day)
    .executeTakeFirst();
  if (earlier !== undefined) return undefined;
  const awarded = await award(tx, {
    accountId,
    source: "active_day",
    sourceId: day,
    baseXp: XP_AMOUNTS.activeDay,
    occurredAt: chargedAt,
  });
  return awarded.status === "awarded" ? awarded : undefined;
}

async function describeLevels(
  tx: Transaction,
  levels: readonly LevelReward[],
): Promise<SessionProgress["levels"]> {
  const items = await itemsById(
    tx,
    levels.flatMap(({ itemId }) => itemId ?? []),
  );
  return levels.map(({ level, itemId, isCompensated }) => {
    const item = itemId === null ? undefined : items.get(itemId);
    return {
      level,
      beads: LEVEL_BEADS,
      booster: itemId !== null,
      item: item === undefined ? null : { name: item.name, compensated: isCompensated },
    };
  });
}
