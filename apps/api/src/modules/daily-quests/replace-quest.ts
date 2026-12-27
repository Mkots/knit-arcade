import type { Transaction } from "@knit-arcade/database";

import { toDay } from "../../utc-day.ts";
import { type ChoiceInput, chooseOne } from "./choice.ts";
import type { DailyQuestsOptions } from "./dependencies.ts";
import { advanceDay, putInPlace, readChoiceInput } from "./quest-day.ts";
import type { Goal } from "./rules.ts";
import { findDay, findQuests, noteReplacement, type StoredQuest } from "./store.ts";

interface ReplacementOrder {
  readonly accountId: string;
  readonly questId: string;
  /** The key of one confirmation of the player. */
  readonly key: string;
}

type RefusalCode =
  | "not_found"
  | "quest_completed"
  | "quest_day_over"
  | "replacement_used"
  | "no_other_quest"
  | "idempotency_conflict";

type ReplacementResult =
  | { readonly status: "replaced"; readonly isRepeated: boolean; readonly quest: StoredQuest }
  | { readonly status: "refused"; readonly code: RefusalCode };

const refuse = (code: RefusalCode): ReplacementResult => ({ status: "refused", code });

/**
 * Puts another quest in the place of an open one of today, once a day. A refusal is an answer and no error, because the caller has to commit
 * a completion that was noticed on the way.
 */
// [impl:daily-quests/fr-014#1]
export async function replaceQuest(
  tx: Transaction,
  dependencies: DailyQuestsOptions,
  { accountId, questId, key }: ReplacementOrder,
): Promise<ReplacementResult> {
  await dependencies.requireActiveAccount(tx, accountId);
  // Read only now. Whoever waited for the lock may have waited over midnight.
  const player = { accountId, day: toDay(dependencies.clock()) };

  const earlier = (await findDay(tx, accountId, { replacementKey: key }))?.replacement;
  if (earlier !== undefined) {
    if (earlier.replacedQuestId !== questId) return refuse("idempotency_conflict");
    return { status: "replaced", isRepeated: true, quest: await findNew(tx, accountId, earlier) };
  }

  const [quest] = await findQuests(tx, { accountId, id: questId });
  if (quest === undefined || isGone(quest)) return refuse("not_found");
  // [impl:daily-quests/fr-016#1]
  if (quest.day !== player.day) return refuse("quest_day_over");
  const current = await advanceDay(tx, dependencies, player);
  if (current.some(({ id, state }) => id === questId && state === "completed")) {
    return refuse("quest_completed");
  }
  if ((await findDay(tx, accountId, player))?.replacement !== undefined) {
    return refuse("replacement_used");
  }

  const input = await readChoiceInput(tx, dependencies, player);
  const goal = chooseAnother(input, quest, current);
  if (goal === undefined) return refuse("no_other_quest");
  const newQuestId = await putInPlace(tx, dependencies, player, { quest, goal, state: "replaced" });
  const replacement = { key, replacedQuestId: questId, newQuestId };
  await noteReplacement(tx, accountId, { day: player.day, replacement });
  return {
    status: "replaced",
    isRepeated: false,
    quest: await findNew(tx, accountId, replacement),
  };
}

const isGone = ({ state }: StoredQuest): boolean => state === "replaced" || state === "exchanged";

function chooseAnother(
  input: ChoiceInput,
  { difficulty }: StoredQuest,
  current: readonly StoredQuest[],
): Goal | undefined {
  if (input.offered.length === 0) return undefined;
  const kinds = current.map(({ kind }) => kind);
  return chooseOne(input, difficulty, kinds, "replace-");
}

/** The new quest as it was created, whatever happened to it since then. */
async function findNew(
  tx: Transaction,
  accountId: string,
  { newQuestId }: { readonly newQuestId: string },
): Promise<StoredQuest> {
  const [quest] = await findQuests(tx, { accountId, id: newQuestId });
  if (quest === undefined) throw new Error("A replacement has no new quest");
  return { ...quest, progress: 0, state: "open", completedAt: null };
}
