import { describeFailure } from "../../migration-failure.ts";
import { type RepeatedWork, repeatWork } from "../../repeat-work.ts";
import { type AlarmOptions, noteWaiting } from "./alarm.ts";
import { type CloseOptions, closeSeason } from "./close-season.ts";
import { limitWaiting } from "./closing-lock.ts";
import { type ClosingConditions, findOpenCondition, type Obstacle } from "./conditions.ts";
import { ensureSeasons } from "./ensure-seasons.ts";

const LOOK_EVERY_MS = 30_000;

export interface SeasonClosingOptions extends CloseOptions, AlarmOptions {
  readonly conditions: ClosingConditions;
  /** Lets the consumers of the announcement begin at once. */
  readonly wake: () => void;
}

interface EndedSeason {
  readonly id: string;
  readonly endsAt: Date;
}

export interface SeasonClosing extends RepeatedWork {
  /** Looks once, and closes every ended season of which nothing is open, the oldest first. */
  readonly close: () => Promise<void>;
}

/** Closes seasons without any action of a person. A season waits for the one before it. */
// [impl:seasons/fr-006#1]
export function createSeasonClosing(options: SeasonClosingOptions): SeasonClosing {
  const { clock, database, logger } = options;
  const close = async (): Promise<void> => {
    await ensureSeasons(database, clock());
    let season = await findOldest(options);
    /* oxlint-disable eslint/no-await-in-loop -- one season after the other */
    while (season !== undefined && (await tryToClose(options, season))) {
      season = await findOldest(options);
    }
    /* oxlint-enable eslint/no-await-in-loop */
  };
  const work = { every: LOOK_EVERY_MS, run: close };
  return { ...repeatWork(work, { logger, failed: "the closing of seasons waits" }), close };
}

function findOldest({
  clock,
  database,
}: Pick<SeasonClosingOptions, "clock" | "database">): Promise<EndedSeason | undefined> {
  return database
    .selectFrom("platform.season")
    .select(["id", "ends_at as endsAt"])
    .where("finalized_at", "is", null)
    .where("ends_at", "<=", clock())
    .orderBy("id")
    .limit(1)
    .executeTakeFirst();
}

/** Returns whether the season is final now. */
async function tryToClose(options: SeasonClosingOptions, season: EndedSeason): Promise<boolean> {
  const { clock, logger, wake } = options;
  const startedAt = clock().getTime();
  let waitingFor: Obstacle | undefined;
  let cause: unknown;
  try {
    waitingFor = await askConditions(options, season);
    if (waitingFor === undefined) {
      const participants = await closeSeason(options, season.id);
      if (participants !== undefined) {
        wake();
        const durationMs = clock().getTime() - startedAt;
        logger.info({ season: season.id, participants, durationMs }, "season finalized");
      }
      return true;
    }
  } catch (error) {
    logger.warn({ season: season.id, failure: describeFailure(error) }, "season close failed");
    waitingFor = "closing";
    cause = error;
  }
  await noteWaiting(options, { season, waitingFor, cause });
  return false;
}

/** In a transaction of its own, because the question about sessions holds up every start until its end. */
const askConditions = ({ conditions, database }: SeasonClosingOptions, { endsAt }: EndedSeason) =>
  database.transaction().execute(async (tx) => {
    await limitWaiting(tx);
    return findOpenCondition(tx, conditions, endsAt);
  });
