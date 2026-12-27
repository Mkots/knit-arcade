import type {
  GameSessionRefunded,
  GameSessionSettled,
  RefundReason,
  Stake,
} from "@knit-arcade/contracts";
import { stakeSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Publish } from "../outbox/index.ts";
import type { SettledSession } from "./participants.ts";
import type { SessionRow } from "./sessions.ts";

/** The database only accepts the stakes of the contract. */
export const readStake = (stake: number): Stake => stakeSchema.parse(stake);

/**
 * Both ends of a session tell the other modules about it, with the charge as the instant of their cause: season, day and tournament
 * follow from it.
 */
// [impl:game-sessions/fr-019#1]
function publishEnd(
  tx: Transaction,
  publish: Publish,
  accountId: string,
  chargedAt: Date,
  event:
    | { readonly name: "game_session.settled"; readonly payload: GameSessionSettled }
    | { readonly name: "game_session.refunded"; readonly payload: GameSessionRefunded },
): Promise<void> {
  return publish(tx, { ...event, version: 1, occurredAt: chargedAt, accountId });
}

export function publishSettlement(
  tx: Transaction,
  publish: Publish,
  { accountId, chargedAt, settledAt, ...session }: SettledSession,
): Promise<void> {
  const instants = { chargedAt: chargedAt.toISOString(), settledAt: settledAt.toISOString() };
  const payload = { ...session, ...instants };
  return publishEnd(tx, publish, accountId, chargedAt, { name: "game_session.settled", payload });
}

export function publishRefund(
  tx: Transaction,
  publish: Publish,
  session: SessionRow,
  end: { readonly reason: RefundReason; readonly amount: number; readonly refundedAt: Date },
): Promise<void> {
  return publishEnd(tx, publish, session.account_id, session.charged_at, {
    name: "game_session.refunded",
    payload: {
      gameSessionId: session.id,
      gameId: session.game_id,
      tournamentId: session.tournament_id,
      chargedAt: session.charged_at.toISOString(),
      stake: readStake(session.stake),
      refundedAt: end.refundedAt.toISOString(),
      amount: end.amount,
      reason: end.reason,
    },
  });
}
