import type { Transaction } from "@knit-arcade/database";

import { describeFailure } from "../../migration-failure.ts";
import { removeOldReports } from "./closed-reports.ts";
import type { Dependencies } from "./dependencies.ts";
import { createNumbers, logRefund } from "./observe.ts";
import { refund } from "./refund.ts";
import { after, isExpired, START_LIMIT_MS } from "./rules.ts";
import { type LockedSession, lockSession } from "./sessions.ts";

const SWEEP_EVERY_MS = 10_000;
const NUMBERS_EVERY_MS = 60_000;
const REMOVE_EVERY_MS = 60 * 60 * 1000;

/** If the last look is older than this, the platform may also have missed reports. */
const INTERRUPTION_MS = 45_000;
/** So long the Game Server has time to repeat them. */
const GRACE_MS = 90_000;

export interface Sweeper {
  /** Looks once, and refunds every session whose time is over. */
  readonly sweep: () => Promise<void>;
  readonly start: () => void;
  /** Resolves when the work in progress has ended. */
  readonly stop: () => Promise<void>;
}

/** Refunds sessions that did not start in time, and those without a sign of life, without any action of the player. */
// [impl:game-sessions/fr-017#1]
export function createSweeper(dependencies: Dependencies): Sweeper {
  const { database, clock, logger } = dependencies;
  let lookedAt: Date | undefined;
  let waitUntil = new Date(0);

  const sweep = async (): Promise<void> => {
    const overdue = await findOverdue(dependencies, clock());
    // Only after an answer of the database, so that the time without it counts as an interruption.
    const now = clock();
    if (lookedAt === undefined || now.getTime() - lookedAt.getTime() > INTERRUPTION_MS) {
      waitUntil = after(now, GRACE_MS);
    }
    lookedAt = now;
    if (now < waitUntil) return;
    for (const session of overdue) {
      // One after the other, so that refunds never take all connections.
      // oxlint-disable-next-line eslint/no-await-in-loop
      await refundOverdue(dependencies, session);
    }
  };

  const writeNumbers = createNumbers(logger);
  const jobs = [
    { every: SWEEP_EVERY_MS, run: sweep },
    { every: NUMBERS_EVERY_MS, run: () => writeNumbers(database, clock()) },
    { every: REMOVE_EVERY_MS, run: () => removeOldReports(database, clock()) },
  ].map((job) => repeat(job, dependencies));

  return {
    sweep,
    start: () => {
      for (const job of jobs) job.start();
    },
    stop: async () => {
      await Promise.all(jobs.map((job) => job.stop()));
    },
  };
}

interface OverdueSession {
  readonly id: string;
  readonly account_id: string;
}

function findOverdue({ database }: Dependencies, now: Date): Promise<OverdueSession[]> {
  return database
    .selectFrom("platform.game_session")
    .select(["id", "account_id"])
    .where((session) =>
      session.or([
        session.and([
          session("state", "=", "charged"),
          session("charged_at", "<=", after(now, -START_LIMIT_MS)),
        ]),
        session.and([
          session("state", "in", ["active", "awaiting_continue"]),
          session("lease_until", "<=", now),
        ]),
      ]),
    )
    .orderBy("charged_at")
    .execute();
}

/** Each one in a transaction of its own. A failure of one does not keep the others from their refund. */
async function refundOverdue(
  dependencies: Dependencies,
  { id, account_id: accountId }: OverdueSession,
): Promise<void> {
  const { database, accounts, clock, logger, reportError, wake } = dependencies;
  try {
    const refunded = await database.transaction().execute(async (tx: Transaction) => {
      await accounts.lockAccount(tx, accountId);
      const session = await lockSession(tx, id);
      const now = clock();
      // A report can have arrived meanwhile.
      const reason = session && findReason(session, now);
      return reason && refund(tx, dependencies, session, { reason, now });
    });
    if (refunded === undefined) return;
    wake();
    logRefund(logger, refunded);
  } catch (error) {
    logger.error({ sessionId: id, failure: describeFailure(error) }, "a refund failed");
    reportError(error, id);
  }
}

function findReason(session: LockedSession, now: Date) {
  if (session.state === "charged") {
    return isExpired(session.charged_at, now) ? "not_started" : undefined;
  }
  // An ended session keeps its last lease.
  if (session.ended_at !== null || session.lease_until === null) return undefined;
  return session.lease_until <= now ? "lease_expired" : undefined;
}

interface Job {
  readonly every: number;
  readonly run: () => Promise<void>;
}

/** Runs a job in an interval, and never twice at the same time. */
function repeat({ every, run }: Job, { logger }: Dependencies) {
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  const attempt = async (): Promise<void> => {
    try {
      await run();
    } catch (error) {
      logger.warn({ failure: describeFailure(error) }, "work on the sessions waits");
    } finally {
      running = undefined;
    }
  };
  const tick = (): void => {
    running ??= attempt();
  };
  return {
    start: () => {
      if (timer !== undefined) return;
      timer = setInterval(tick, every);
      tick();
    },
    stop: async () => {
      clearInterval(timer);
      timer = undefined;
      await running;
    },
  };
}
