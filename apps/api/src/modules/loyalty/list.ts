import { loyaltyCauseSchema, type LoyaltyGrant, type LoyaltyGrants } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

const PAGE_SIZE = 20;

/**
 * One page, the newest first. The identifier of a new grant is higher than all earlier ones of the player, so a page after another one neither
 * repeats nor misses an entry.
 */
// [impl:loyalty/fr-014#1]
export async function readGrants(
  database: Database,
  accountId: string,
  after: string | undefined,
): Promise<LoyaltyGrants> {
  // One more than a page has, to know whether there is another page.
  const rows = await selectGrants(database, accountId)
    .$if(after !== undefined, (query) => query.where("id", "<", after ?? ""))
    .limit(PAGE_SIZE + 1)
    .execute();
  const grants = rows.slice(0, PAGE_SIZE).map(describeGrant);
  return { grants, nextAfter: rows.length > PAGE_SIZE ? (grants.at(-1)?.id ?? null) : null };
}

export const selectGrants = (database: Database, accountId: string) =>
  database
    .selectFrom("platform.loyalty_grant")
    .selectAll()
    .where("account_id", "=", accountId)
    .orderBy("id", "desc");

type Row = Awaited<ReturnType<ReturnType<typeof selectGrants>["execute"]>>[number];

export function describeGrant({
  id,
  cause,
  reference_id: referenceId,
  decided_at: decidedAt,
  base,
  multiplier,
  booster,
  amount,
  provisional,
  final_multiplier: finalMultiplier,
  correction,
}: Row): LoyaltyGrant {
  return {
    id,
    cause: loyaltyCauseSchema.parse(cause),
    referenceId,
    decidedAt: decidedAt.toISOString(),
    base,
    multiplier,
    booster,
    amount,
    provisional,
    correction:
      finalMultiplier === null || correction === null
        ? null
        : { multiplier: finalMultiplier, amount: correction },
  };
}
