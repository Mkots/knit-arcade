import {
  QUEST_DIFFICULTIES,
  questDifficultySchema,
  questKindSchema,
  questReasonSchema,
  type QuestKind,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { type RawBuilder, sql } from "kysely";
import { z } from "zod";

import type { Goal, PlayedSession } from "./rules.ts";

/** The driver would turn a day into an instant in the time zone of the process. */
const dayAsText = sql<string>`to_char(day, 'YYYY-MM-DD')`;
const asDay = (day: string): RawBuilder<Date> => sql<Date>`${day}::date`;

const stateSchema = z.enum(["open", "completed", "replaced", "exchanged"]);

export interface StoredQuest extends Goal {
  readonly id: string;
  /** In UTC. */
  readonly day: string;
  readonly progress: number;
  readonly state: z.infer<typeof stateSchema>;
  /** Sessions that were charged earlier do not count. */
  readonly countsFrom: Date;
  readonly completedAt: Date | null;
}

const columns = [
  "id",
  "difficulty",
  "kind",
  "game_id",
  "target",
  "reason",
  "progress",
  "state",
  "counts_from",
  "completed_at",
] as const;

interface QuestSearch {
  readonly accountId: string;
  readonly id?: string;
  /** Finds the quests that are shown for this day, and no replaced ones. */
  readonly currentOn?: string;
  readonly completedBy?: string;
}

/** The earliest day comes first, and an easy quest before a medium and a hard one. */
export async function findQuests(
  tx: Database,
  { accountId, id, currentOn, completedBy }: QuestSearch,
): Promise<StoredQuest[]> {
  let query = tx
    .selectFrom("platform.quest")
    .select(columns)
    .select(dayAsText.as("dayText"))
    .where("account_id", "=", accountId)
    .orderBy("day")
    .orderBy(sql`array_position(${sql.val(QUEST_DIFFICULTIES)}::text[], difficulty)`)
    .orderBy("id");
  if (id !== undefined) query = query.where("id", "=", id);
  if (completedBy !== undefined) query = query.where("completed_by", "=", completedBy);
  if (currentOn !== undefined) {
    query = query.where("day", "=", asDay(currentOn)).where("state", "in", ["open", "completed"]);
  }
  const rows = await query.execute();
  return rows.map((row) => ({
    id: row.id,
    day: row.dayText,
    difficulty: questDifficultySchema.parse(row.difficulty),
    kind: questKindSchema.parse(row.kind),
    gameId: row.game_id,
    target: row.target,
    reason: questReasonSchema.parse(row.reason),
    progress: row.progress,
    state: stateSchema.parse(row.state),
    countsFrom: row.counts_from,
    completedAt: row.completed_at,
  }));
}

export async function insertQuests(
  tx: Transaction,
  accountId: string,
  quests: readonly Pick<
    StoredQuest,
    "id" | "day" | "countsFrom" | Exclude<keyof Goal, "difficulty"> | "difficulty"
  >[],
): Promise<void> {
  await tx
    .insertInto("platform.quest")
    .values(
      quests.map(({ id, day, difficulty, kind, gameId, target, reason, countsFrom }) => ({
        id,
        account_id: accountId,
        day: asDay(day),
        difficulty,
        kind,
        game_id: gameId,
        target,
        reason,
        counts_from: countsFrom,
      })),
    )
    .execute();
}

export async function storeProgress(
  tx: Transaction,
  id: string,
  progress: number,
  completedBy: PlayedSession | undefined,
): Promise<void> {
  await tx
    .updateTable("platform.quest")
    .set({
      progress,
      ...(completedBy !== undefined && {
        state: "completed",
        completed_at: completedBy.chargedAt,
        completed_by: completedBy.gameSessionId,
      }),
    })
    .where("id", "=", id)
    .where("state", "=", "open")
    .execute();
}

/** Takes an open quest out of its day, so that another one can have its place. */
export async function removeFromDay(
  tx: Transaction,
  id: string,
  state: "replaced" | "exchanged",
): Promise<void> {
  await tx
    .updateTable("platform.quest")
    .set({ state })
    .where("id", "=", id)
    .where("state", "=", "open")
    .execute();
}

/** What is known about the replacement of a day. */
interface QuestDay {
  readonly day: string;
  readonly replacement:
    | { readonly key: string; readonly replacedQuestId: string; readonly newQuestId: string }
    | undefined;
}

export async function findDay(
  tx: Database,
  accountId: string,
  search: { readonly day: string } | { readonly replacementKey: string },
): Promise<QuestDay | undefined> {
  const row = await tx
    .selectFrom("platform.quest_day")
    .select(["replacement_key", "replaced_quest_id", "new_quest_id"])
    .select(dayAsText.as("dayText"))
    .where("account_id", "=", accountId)
    .where((query) =>
      "day" in search
        ? query("day", "=", asDay(search.day))
        : query("replacement_key", "=", search.replacementKey),
    )
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const { dayText: day, replacement_key: key } = row;
  const { replaced_quest_id: replacedQuestId, new_quest_id: newQuestId } = row;
  // The table only allows all of them or none.
  if (key === null || replacedQuestId === null || newQuestId === null) {
    return { day, replacement: undefined };
  }
  return { day, replacement: { key, replacedQuestId, newQuestId } };
}

export async function insertDay(
  tx: Transaction,
  accountId: string,
  day: string,
  createdAt: Date,
): Promise<void> {
  await tx
    .insertInto("platform.quest_day")
    .values({ account_id: accountId, day: asDay(day), created_at: createdAt })
    .execute();
}

export async function noteReplacement(
  tx: Transaction,
  accountId: string,
  { day, replacement }: Required<QuestDay>,
): Promise<void> {
  await tx
    .updateTable("platform.quest_day")
    .set({
      replacement_key: replacement?.key ?? null,
      replaced_quest_id: replacement?.replacedQuestId ?? null,
      new_quest_id: replacement?.newQuestId ?? null,
    })
    .where("account_id", "=", accountId)
    .where("day", "=", asDay(day))
    .execute();
}

const textSchema = z.record(z.string(), z.string());

export interface StoredTemplate {
  readonly id: string;
  readonly kind: QuestKind;
  readonly enabled: boolean;
  /** For each language. */
  readonly text: Readonly<Record<string, string>>;
}

export async function readTemplates(tx: Database): Promise<StoredTemplate[]> {
  const rows = await tx
    .selectFrom("platform.quest_template")
    .select(["id", "kind", "enabled", "text"])
    .execute();
  return rows.map(({ id, kind, enabled, text }) => ({
    id,
    kind: questKindSchema.parse(kind),
    enabled,
    text: textSchema.parse(text),
  }));
}

/** Removes at most so many days before a day, with their quests. Returns how many there were. */
export async function deleteDaysBefore(
  tx: Transaction,
  day: string,
  limit: number,
): Promise<number> {
  const { numAffectedRows } = await sql`
    delete from platform.quest_day where (account_id, day) in (
      select account_id, day from platform.quest_day where day < ${asDay(day)} order by day limit ${limit}
    )`.execute(tx);
  return Number(numAffectedRows ?? 0);
}
