import { randomUUIDv7 } from "node:crypto";

import type { LoyaltyCause } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { LedgerEntry, PostableKind } from "../wallet/index.ts";
import { calculateStitches, PLAIN_PERMILLE, takesBooster } from "./calculate.ts";
import type { Cause, Occasion } from "./causes.ts";
import type { LoyaltyOptions } from "./dependencies.ts";
import { readFactors } from "./factors.ts";

type Dependencies = Pick<LoyaltyOptions, "clock" | "logger" | "post">;

/** A grant as it was paid, whatever was added to it later. */
export interface Grant {
  readonly referenceId: string;
  readonly amount: number;
  readonly wasProvisional: boolean;
}

const POSTINGS: Readonly<
  Record<
    LoyaltyCause,
    { readonly kind: PostableKind; readonly keyOf: (accountId: string, id: string) => string }
  >
> = {
  session: { kind: "loyalty_session", keyOf: (_, id) => `loyalty:session:${id}` },
  active_day: {
    kind: "loyalty_activity",
    keyOf: (account, day) => `loyalty:day:${account}:${day}`,
  },
  tournament_entry: { kind: "loyalty_tournament", keyOf: (_, id) => `loyalty:entry:${id}` },
};

/**
 * Pays the stitches of each cause, or returns the grant that a cause has already. The caller has locked the account and then the wallet. An
 * error leaves nothing behind, because everything belongs to the transaction of the caller.
 */
// [impl:loyalty/fr-007#1]
export async function grantStitches(
  tx: Transaction,
  dependencies: Dependencies,
  occasion: Occasion,
): Promise<Grant[]> {
  const factors = await readFactors(tx, occasion);
  const grants: Grant[] = [];
  for (const cause of occasion.causes) {
    // One connection runs them one after the other.
    // oxlint-disable-next-line eslint/no-await-in-loop
    grants.push(await grantOne(tx, dependencies, { occasion, factors, cause }));
  }
  return grants;
}

interface Request {
  readonly occasion: Occasion;
  readonly factors: Awaited<ReturnType<typeof readFactors>>;
  readonly cause: Cause;
}

async function grantOne(
  tx: Transaction,
  { clock, logger, post }: Dependencies,
  { occasion: { accountId, decidedAt }, factors, cause }: Request,
): Promise<Grant> {
  const { seasonId, multiplier, isFinal } = factors;
  const booster = takesBooster(cause.kind) ? factors.booster : PLAIN_PERMILLE;
  const id = randomUUIDv7();
  const amount = calculateStitches(cause.base, { multiplier, booster });
  // Everything that the calculation used, so that it can be repeated after a coefficient has changed.
  // [impl:loyalty/fr-011#1]
  const { numInsertedOrUpdatedRows: inserted } = await tx
    .insertInto("platform.loyalty_grant")
    .values({
      id,
      account_id: accountId,
      cause: cause.kind,
      cause_id: cause.id,
      reference_id: cause.referenceId,
      season_id: seasonId,
      decided_at: decidedAt,
      base: cause.base,
      multiplier,
      booster,
      amount,
      // [impl:loyalty/fr-008#1]
      provisional: !isFinal,
      created_at: clock(),
    })
    .onConflict((conflict) => conflict.columns(["account_id", "cause", "cause_id"]).doNothing())
    .executeTakeFirstOrThrow();
  if (inserted === 0n) return readGrant(tx, accountId, cause);

  const { kind, keyOf } = POSTINGS[cause.kind];
  await post(
    tx,
    describePosting({ key: keyOf(accountId, cause.id), kind, grantId: id, accountId, amount }),
  );
  logger.debug({ cause: cause.kind, amount, provisional: !isFinal }, "loyalty granted");
  return { referenceId: cause.referenceId, amount, wasProvisional: !isFinal };
}

async function readGrant(tx: Transaction, accountId: string, { kind, id }: Cause): Promise<Grant> {
  const row = await tx
    .selectFrom("platform.loyalty_grant")
    .select(["reference_id", "amount", "provisional", "final_multiplier"])
    .where("account_id", "=", accountId)
    .where("cause", "=", kind)
    .where("cause_id", "=", id)
    .executeTakeFirstOrThrow();
  return {
    referenceId: row.reference_id,
    amount: row.amount,
    wasProvisional: row.provisional || row.final_multiplier !== null,
  };
}

interface Payment {
  readonly key: string;
  readonly kind: PostableKind;
  readonly grantId: string;
  readonly accountId: string;
  readonly amount: number;
}

/** New stitches for a player, with the grant as the reason. */
export function describePosting({ key, kind, grantId, accountId, amount }: Payment): LedgerEntry {
  return {
    key,
    kind,
    reference: { type: "grant", id: grantId },
    postings: [
      { side: "issuance", currency: "stitches", amount: -amount },
      { side: "player", accountId, currency: "stitches", amount },
    ],
  };
}
