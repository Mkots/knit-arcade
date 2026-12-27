import type { RefundReason } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Dependencies } from "./dependencies.ts";
import { publishRefund } from "./events.ts";
import { continuePrice } from "./rules.ts";
import { describePosting, type LockedSession, type SessionRow } from "./sessions.ts";

interface RefundCause {
  readonly reason: RefundReason;
  /** The instant of the refund, read after the locks. */
  readonly now: Date;
  /** Only for a cancellation by the player. */
  readonly cancelKey?: string;
}

export interface Refunded {
  readonly status: "refunded";
  readonly session: SessionRow;
  readonly reason: RefundReason;
  readonly now: Date;
}

/**
 * Ends an open session without a result, and returns everything that was paid for it. The caller has locked the account and the
 * session, and has checked that the reason still holds. No participant is asked, because nothing was granted.
 */
export async function refund(
  tx: Transaction,
  { wallet, publish }: Pick<Dependencies, "wallet" | "publish">,
  session: LockedSession,
  { reason, now, cancelKey }: RefundCause,
): Promise<Refunded> {
  const amount = session.stake + session.continues.length * continuePrice(session.stake);
  await wallet.post(tx, describePosting(session, "refund", amount));
  await tx
    .updateTable("platform.game_session_continue")
    .set({ state: "returned" })
    .where("session_id", "=", session.id)
    .execute();
  await tx
    .updateTable("platform.game_session")
    .set({
      state: "refunded",
      ended_at: now,
      offer_number: null,
      offer_until: null,
      refund_reason: reason,
      refund_amount: amount,
      cancel_key: cancelKey ?? null,
    })
    .where("id", "=", session.id)
    .execute();
  await publishRefund(tx, publish, session, { reason, amount, refundedAt: now });
  return { status: "refunded", session, reason, now };
}
