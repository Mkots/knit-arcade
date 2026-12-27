import type { SettlementParticipant } from "../game-sessions/index.ts";
import { describeSession } from "./causes.ts";
import type { LoyaltyOptions } from "./dependencies.ts";
import { grantStitches } from "./grant.ts";

/** Grants the stitches of a session in the transaction of its settlement, which has locked the account, the session and the wallet. */
// [impl:loyalty/fr-002#1]
export function createSettlementParticipant(
  dependencies: Pick<LoyaltyOptions, "clock" | "logger" | "post">,
): SettlementParticipant {
  return {
    name: "loyalty",
    settle: async (tx, session) => {
      const [spent, activeDay] = await grantStitches(tx, dependencies, describeSession(session));
      if (spent === undefined || activeDay === undefined) throw new Error("A grant is missing");
      const isFirstOfDay = activeDay.referenceId === session.gameSessionId;
      return {
        stitches: spent.amount,
        activeDayStitches: isFirstOfDay ? activeDay.amount : 0,
        provisional: spent.wasProvisional,
      };
    },
  };
}
