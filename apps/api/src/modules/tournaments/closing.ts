import { describeFailure } from "../../migration-failure.ts";
import { type RepeatedWork, repeatWork } from "../../repeat-work.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { concludeTournament, type FinalizeOptions } from "./finalize.ts";
import { lockTournament } from "./tables.ts";

const LOOK_EVERY_MS = 5000;
const OVERDUE_MS = 30 * 60 * 1000;

type ClosingOptions = FinalizeOptions &
  Pick<TournamentsOptions, "logger" | "reportError" | "sessions" | "wake">;

export interface Closing extends RepeatedWork {
  /** Looks once, and ends every tournament whose time is over and in which nothing is open. */
  readonly close: () => Promise<void>;
}

/** Ends tournaments without any action of a person. */
// [impl:tournaments/fr-012#1]
export function createClosing(options: ClosingOptions): Closing {
  const { clock, database, logger } = options;
  const reportOverdue = createOverdueReports(options);

  const close = async (): Promise<void> => {
    const ended = await database
      .selectFrom("platform.tournament")
      .select(["id", "ends_at as endsAt"])
      .where("state", "in", ["open", "closing"])
      .where("ends_at", "<=", clock())
      .orderBy("ends_at")
      .orderBy("id")
      .execute();
    for (const tournament of ended) {
      // One after the other, so that a closing never takes all connections.
      // oxlint-disable-next-line eslint/no-await-in-loop
      const isOver = await tryToConclude(options, tournament.id);
      if (!isOver) reportOverdue(tournament);
    }
  };
  return {
    ...repeatWork(
      { every: LOOK_EVERY_MS, run: close },
      { logger, failed: "the closing of tournaments waits" },
    ),
    close,
  };
}

/** Returns whether the tournament has ended. A failure of one does not keep the others from their end. */
async function tryToConclude(options: ClosingOptions, tournamentId: string): Promise<boolean> {
  const { clock, database, logger, reportError, sessions, wake } = options;
  const startedAt = clock().getTime();
  try {
    await beginClosing(options, tournamentId);
    // In a transaction without any lock. No session can be added after the closing has begun.
    const isOpen = await database
      .transaction()
      .execute((tx) => sessions.hasOpenSessions(tx, { tournamentId }));
    if (isOpen) return false;
    const conclusion = await concludeTournament(options, tournamentId);
    if (conclusion === undefined) return true;
    wake();
    const { state, participants, pool } = conclusion;
    const durationMs = clock().getTime() - startedAt;
    logger.info({ tournamentId, participants, pool, durationMs }, `tournament ${state}`);
    return true;
  } catch (error) {
    logger.warn({ tournamentId, failure: describeFailure(error) }, "tournament close failed");
    reportError(error, tournamentId);
    return false;
  }
}

/** Waits for entries and starts that are being committed. Whoever comes later finds the tournament closing. */
async function beginClosing(
  { clock, database, logger }: ClosingOptions,
  tournamentId: string,
): Promise<void> {
  const hasBegun = await database.transaction().execute(async (tx) => {
    const tournament = await lockTournament(tx, tournamentId, "update");
    // Without an entry, its window can have been changed meanwhile.
    if (tournament?.state !== "open" || tournament.endsAt > clock()) return false;
    await tx
      .updateTable("platform.tournament")
      .set({ state: "closing" })
      .where("id", "=", tournamentId)
      .execute();
    return true;
  });
  if (hasBegun) logger.info({ tournamentId }, "tournament closing");
}

/** Tells the operator 30 minutes after the end, and again every 30 minutes. */
function createOverdueReports({ clock, logger }: Pick<ClosingOptions, "clock" | "logger">) {
  const reported = new Map<string, number>();
  return ({ id, endsAt }: { readonly id: string; readonly endsAt: Date }): void => {
    const waitedMs = clock().getTime() - endsAt.getTime();
    const times = Math.floor(waitedMs / OVERDUE_MS);
    if (times === (reported.get(id) ?? 0)) return;
    reported.set(id, times);
    logger.error({ tournamentId: id, waitedMs }, "tournament close overdue");
  };
}
