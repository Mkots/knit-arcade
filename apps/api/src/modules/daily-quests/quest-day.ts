import { randomUUIDv7 } from "node:crypto";

import { QUEST_KINDS, type QuestKind } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { settledSessions } from "../game-sessions/index.ts";
import { XP_AMOUNTS } from "../progression/index.ts";
import { type ChoiceInput, chooseOne, chooseTrio } from "./choice.ts";
import type { DailyQuestsOptions } from "./dependencies.ts";
import {
  byDifficulty,
  FIXED_TRIO,
  type Goal,
  measureProgress,
  type PlayedSession,
  QUEST_STITCHES,
} from "./rules.ts";
import {
  findDay,
  findQuests,
  insertDay,
  insertQuests,
  readTemplates,
  removeFromDay,
  type StoredQuest,
  storeProgress,
} from "./store.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 14;

export type QuestDependencies = Pick<
  DailyQuestsOptions,
  "clock" | "logger" | "publishedGames" | "grantBundle" | "awardXp"
>;

/** A day in UTC of a player, whose account is locked. */
export interface DayOfPlayer {
  readonly accountId: string;
  readonly day: string;
}

const startOf = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
const addDays = (day: string, count: number): Date =>
  new Date(startOf(day).getTime() + count * DAY_MS);

/** Finds the quests of a day, easy first, and creates them if there are none. Without an offered game, there are none. */
// [impl:daily-quests/fr-001#1]
export async function ensureDay(
  tx: Transaction,
  dependencies: QuestDependencies,
  player: DayOfPlayer,
): Promise<StoredQuest[]> {
  const { clock, logger } = dependencies;
  const { accountId, day } = player;
  if ((await findDay(tx, accountId, { day })) === undefined) {
    const input = await readChoiceInput(tx, dependencies, player);
    // [impl:daily-quests/fr-008#1]
    if (input.offered.length === 0) return [];
    const goals = chooseTrio(input);
    await insertDay(tx, accountId, day, clock());
    await insertQuests(
      tx,
      accountId,
      goals.map((goal) => ({ ...goal, id: randomUUIDv7(), day, countsFrom: startOf(day) })),
    );
    for (const goal of goals) logger.info(describeForLog(goal), "quest created");
  }
  return readCurrent(tx, player);
}

async function readCurrent(
  tx: Transaction,
  { accountId, day }: DayOfPlayer,
): Promise<StoredQuest[]> {
  return (await findQuests(tx, { accountId, currentOn: day })).toSorted(byDifficulty);
}

export const describeForLog = ({ kind, difficulty, target }: Goal) => ({
  kind,
  difficulty,
  target,
});

/** Everything that decides about new quests of a day, as it is at this moment. */
export async function readChoiceInput(
  tx: Transaction,
  { publishedGames }: Pick<QuestDependencies, "publishedGames">,
  { accountId, day }: DayOfPlayer,
): Promise<ChoiceInput> {
  const offered = (await publishedGames(tx)).map(({ id }) => id);
  const chargedFrom = addDays(day, -HISTORY_DAYS);
  const history = await readSessions(tx, { accountId, chargedFrom, chargedBefore: startOf(day) });
  return { accountId, day, offered, history, enabled: await readEnabledKinds(tx) };
}

async function readEnabledKinds(tx: Transaction): Promise<ReadonlySet<QuestKind>> {
  const templates = await readTemplates(tx);
  const disabled = new Set(templates.filter(({ enabled }) => !enabled).map(({ kind }) => kind));
  return new Set(QUEST_KINDS.filter((kind) => !disabled.has(kind)));
}

/** Only paid sessions with a result are found, whatever their end. A demo is never stored, and a refund has no result. */
// [impl:daily-quests/fr-010#1]
async function readSessions(
  tx: Transaction,
  search: {
    readonly accountId: string;
    readonly chargedFrom: Date;
    readonly chargedBefore: Date;
  },
): Promise<PlayedSession[]> {
  const sessions: PlayedSession[] = [];
  let page = await settledSessions(tx, search);
  for (let last = page.at(-1); last !== undefined; last = page.at(-1)) {
    sessions.push(...page);
    // Each page starts after the one before.
    // oxlint-disable-next-line no-await-in-loop
    page = await settledSessions(tx, { ...search, after: last });
  }
  return sessions;
}

/**
 * Brings the open quests of a day up to date, and grants the reward of each one that is completed by it, all in the transaction of the
 * caller. Returns the quests as they are now.
 */
// [impl:daily-quests/fr-013#1]
export async function advanceDay(
  tx: Transaction,
  dependencies: QuestDependencies,
  player: DayOfPlayer,
): Promise<StoredQuest[]> {
  const { accountId, day } = player;
  const open = (await readCurrent(tx, player)).filter(({ state }) => state === "open");
  if (open.length === 0) return readCurrent(tx, player);
  const sessions = await readSessions(tx, {
    accountId,
    chargedFrom: startOf(day),
    chargedBefore: addDays(day, 1),
  });
  for (const quest of open) {
    const counted = sessions.filter(({ chargedAt }) => chargedAt >= quest.countsFrom);
    const { progress, completedBy } = measureProgress(quest, counted);
    if (progress === quest.progress) continue;
    /* oxlint-disable no-await-in-loop -- one transaction has one connection */
    if (completedBy !== undefined) {
      await grantReward(tx, dependencies, { accountId, quest, occurredAt: completedBy.chargedAt });
    }
    await storeProgress(tx, quest.id, progress, completedBy);
    /* oxlint-enable no-await-in-loop */
  }
  return readCurrent(tx, player);
}

interface CompletedQuest {
  readonly accountId: string;
  readonly quest: StoredQuest;
  /** The charge of the session that completed it. Day and season of the reward follow from it. */
  readonly occurredAt: Date;
}

async function grantReward(
  tx: Transaction,
  { logger, grantBundle, awardXp }: QuestDependencies,
  { accountId, quest, occurredAt }: CompletedQuest,
): Promise<void> {
  const stitches = QUEST_STITCHES[quest.difficulty];
  await grantBundle(tx, {
    accountId,
    source: "quest",
    sourceKey: quest.id,
    bundle: { beads: 0, stitches, boosters: [], items: [] },
    occurredAt,
  });
  await awardXp(tx, {
    accountId,
    source: "quest",
    sourceId: quest.id,
    baseXp: XP_AMOUNTS.quest,
    occurredAt,
  });
  logger.info(describeForLog(quest), "quest completed");
}

/** Puts another quest in the place of each unfinished one whose game nobody can start any more. */
// [impl:daily-quests/fr-009#1]
export async function exchangeWithdrawn(
  tx: Transaction,
  dependencies: QuestDependencies,
  player: DayOfPlayer,
): Promise<StoredQuest[]> {
  const quests = await readCurrent(tx, player);
  const named = quests.filter(({ state, gameId }) => state === "open" && gameId !== null);
  if (named.length === 0) return quests;
  const input = await readChoiceInput(tx, dependencies, player);
  const withdrawn = named.filter(
    ({ gameId }) => gameId !== null && !input.offered.includes(gameId),
  );
  // While no game is offered, no quest can be fulfilled.
  if (withdrawn.length === 0 || input.offered.length === 0) return quests;

  const kinds = new Map(quests.map(({ id, kind }) => [id, kind]));
  for (const quest of withdrawn) {
    const { difficulty } = quest;
    const goal =
      chooseOne(input, difficulty, [...kinds.values()], "exchange-") ?? FIXED_TRIO[difficulty];
    // oxlint-disable-next-line no-await-in-loop -- one transaction has one connection
    await putInPlace(tx, dependencies, player, { quest, goal, state: "exchanged" });
    kinds.set(quest.id, goal.kind);
  }
  return readCurrent(tx, player);
}

interface Change {
  readonly quest: StoredQuest;
  readonly goal: Goal;
  readonly state: "replaced" | "exchanged";
}

/** Ends an open quest and starts another one, which only counts what is charged from now on. */
// [impl:daily-quests/fr-015#1]
export async function putInPlace(
  tx: Transaction,
  { clock, logger }: Pick<QuestDependencies, "clock" | "logger">,
  { accountId, day }: DayOfPlayer,
  { quest, goal, state }: Change,
): Promise<string> {
  const id = randomUUIDv7();
  await removeFromDay(tx, quest.id, state);
  // A session of this millisecond may have been charged before.
  const countsFrom = new Date(clock().getTime() + 1);
  await insertQuests(tx, accountId, [{ ...goal, id, day, countsFrom }]);
  logger.info({ ...describeForLog(quest), new: describeForLog(goal) }, `quest ${state}`);
  return id;
}
