import type { Database, Transaction } from "@knit-arcade/database";

import { describeFailure } from "../../migration-failure.ts";
import { loyaltyMultiplier } from "../seasons/index.ts";
import { calculateStitches } from "./calculate.ts";
import type { LoyaltyOptions } from "./dependencies.ts";
import { describePosting } from "./grant.ts";

const LOOK_EVERY_MS = 60_000;
/** Every grant has to be final this long after its season multiplier. */
const LATE_AFTER_MS = 5 * 60_000;

export interface Correction {
  /** Looks for seasons with provisional grants now, then every minute, and whenever it is woken. */
  readonly start: () => void;
  readonly wake: () => void;
  /** Resolves when the account in progress is done. The others wait for the next start. */
  readonly stop: () => Promise<void>;
}

type Dependencies = Omit<LoyaltyOptions, "levelOf">;

/** Pays the difference between the provisional and the final multiplier, one account after the other. */
export function createCorrection(dependencies: Dependencies): Correction {
  const { logger } = dependencies;
  const alarmed = new Set<string>();
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  let isWoken = false;
  const isStopped = (): boolean => timer === undefined;

  const work = async (): Promise<void> => {
    while (isWoken && !isStopped()) {
      isWoken = false;
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one look after the other
        await correctSeasons(dependencies, alarmed, isStopped);
      } catch (error) {
        logger.warn({ failure: describeFailure(error) }, "the correction of loyalty waits");
      }
    }
    running = undefined;
  };
  const wake = (): void => {
    isWoken = true;
    if (!isStopped()) running ??= work();
  };

  return {
    wake,
    start: () => {
      if (timer !== undefined) return;
      timer = setInterval(wake, LOOK_EVERY_MS);
      wake();
    },
    stop: async () => {
      clearInterval(timer);
      timer = undefined;
      await running;
    },
  };
}

async function correctSeasons(
  dependencies: Dependencies,
  alarmed: Set<string>,
  isStopped: () => boolean,
): Promise<void> {
  const { database, clock, logger, reportError } = dependencies;
  const runs = await database
    .selectFrom("platform.loyalty_correction_run")
    .select(["season_id", "finalized_at"])
    .where("completed_at", "is", null)
    .orderBy("season_id")
    .execute();
  for (const { season_id: seasonId, finalized_at: finalizedAt } of runs) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- corrections never take more than one connection
    const isComplete = await correctSeason(dependencies, seasonId, isStopped);
    if (isStopped()) return;
    const isLate = clock().getTime() - finalizedAt.getTime() > LATE_AFTER_MS;
    if (isComplete || !isLate || alarmed.has(seasonId)) continue;
    alarmed.add(seasonId);
    logger.error({ seasonId }, "the correction of loyalty is late");
    reportError(new Error("Provisional grants of a season are not corrected in time"), seasonId);
  }
}

/** Returns whether every grant of the season is final now. An account that fails does not keep the others waiting. */
async function correctSeason(
  dependencies: Dependencies,
  seasonId: string,
  isStopped: () => boolean,
): Promise<boolean> {
  const { database, clock, logger } = dependencies;
  const total = { grants: 0, stitches: 0 };
  let after: string | undefined;
  /* oxlint-disable eslint/no-await-in-loop -- one account after the other */
  while (!isStopped()) {
    const accountId = await findProvisional(database, seasonId, after);
    if (accountId === undefined) break;
    try {
      const corrected = await database
        .transaction()
        .execute((tx) => correctAccount(tx, dependencies, { accountId, seasonId }));
      total.grants += corrected.grants;
      total.stitches += corrected.stitches;
    } catch (error) {
      logger.warn({ seasonId, failure: describeFailure(error) }, "a correction of loyalty failed");
    }
    after = accountId;
  }
  /* oxlint-enable eslint/no-await-in-loop */
  if (total.grants > 0) logger.info({ seasonId, ...total }, "loyalty corrected");
  if ((await findProvisional(database, seasonId)) !== undefined) return false;
  // Whoever is granted something for this season from now on gets the final multiplier at once.
  await database
    .updateTable("platform.loyalty_correction_run")
    .set({ completed_at: clock() })
    .where("season_id", "=", seasonId)
    .execute();
  return true;
}

async function findProvisional(
  database: Database,
  seasonId: string,
  after?: string,
): Promise<string | undefined> {
  const row = await database
    .selectFrom("platform.loyalty_grant")
    .select("account_id")
    .where("season_id", "=", seasonId)
    .where("provisional", "=", true)
    .$if(after !== undefined, (query) => query.where("account_id", ">", after ?? ""))
    .orderBy("account_id")
    .limit(1)
    .executeTakeFirst();
  return row?.account_id;
}

/** Calculates each provisional grant again from what it recorded. Afterwards it is final, so nobody finds it a second time. */
// [impl:loyalty/fr-009#1]
async function correctAccount(
  tx: Transaction,
  { lockAccount, lockWallets, post }: Dependencies,
  { accountId, seasonId }: { readonly accountId: string; readonly seasonId: string },
): Promise<{ readonly grants: number; readonly stitches: number }> {
  await lockAccount(tx, accountId);
  await lockWallets(tx, [accountId]);
  const { permille, final } = await loyaltyMultiplier(tx, accountId, seasonId);
  if (!final) throw new Error("The multiplier of a finalized season is not final");
  // A deletion that was faster has removed them.
  const grants = await tx
    .selectFrom("platform.loyalty_grant")
    .select(["id", "base", "booster", "amount"])
    .where("account_id", "=", accountId)
    .where("season_id", "=", seasonId)
    .where("provisional", "=", true)
    .orderBy("id")
    .forUpdate()
    .execute();
  let stitches = 0;
  for (const { id, base, booster, amount } of grants) {
    const correction = calculateStitches(base, { multiplier: permille, booster }) - amount;
    /* oxlint-disable eslint/no-await-in-loop -- one connection runs them one after the other */
    if (correction > 0) {
      const key = `loyalty:correction:${id}`;
      const kind = "loyalty_season_topup";
      await post(tx, describePosting({ key, kind, grantId: id, accountId, amount: correction }));
    }
    await tx
      .updateTable("platform.loyalty_grant")
      .set({ provisional: false, final_multiplier: permille, correction })
      .where("id", "=", id)
      .execute();
    /* oxlint-enable eslint/no-await-in-loop */
    stitches += correction;
  }
  return { grants: grants.length, stitches };
}
