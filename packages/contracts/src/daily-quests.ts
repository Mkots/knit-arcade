import { z } from "zod";

import { localizedText } from "./publications.ts";

// Daily quests for browsers and as documents of the CMS. See specs/013-daily-quests.

const instant = z.iso.datetime({ precision: 3 });

/** In the order in which they are shown. */
export const QUEST_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const questDifficultySchema = z.enum(QUEST_DIFFICULTIES);

/** In the order in which a choice looks at them. */
export const QUEST_KINDS = [
  "play_sessions",
  "total_performance",
  "reach_performance",
  "favourite_game",
  "rare_game",
  "different_games",
] as const;
export const questKindSchema = z.enum(QUEST_KINDS);

export const questReasonSchema = z.enum([
  "usual_day",
  "usual_result",
  "favourite_game",
  "rarely_played",
  "variety",
  "first_steps",
]);

/** A document of the kind `quest-template`. Conditions, targets and rewards are the same for everybody and are no fields. */
export const questTemplateDocumentSchema = z.strictObject({
  kind: questKindSchema,
  enabled: z.boolean(),
  text: localizedText({ max: 120 }),
});

export const questSchema = z.object({
  id: z.uuid(),
  /** In UTC. */
  day: z.iso.date(),
  difficulty: questDifficultySchema,
  kind: questKindSchema,
  /** Has the placeholders `{target}` and `{game}`. */
  text: z.string(),
  game: z.object({ id: z.string(), title: z.string() }).nullable(),
  target: z.int().positive(),
  progress: z.int().nonnegative(),
  state: z.enum(["open", "completed"]),
  reason: questReasonSchema,
  reward: z.object({ stitches: z.int().positive(), xp: z.int().positive() }),
  completedAt: instant.nullable(),
});

/** The answer of `GET /v1/quests`. */
export const questsSchema = z.object({
  day: z.iso.date(),
  /** Excluded. */
  endsAt: instant,
  serverTime: instant,
  replacementAvailable: z.boolean(),
  /** One of each difficulty, or none while no game is offered. With a session, only what it completed. */
  quests: z.array(questSchema),
});

/** The answer of `POST /v1/quests/{id}/replace`. */
export const questReplacementSchema = z.object({
  replacedQuestId: z.uuid(),
  quest: questSchema,
});

export type QuestDifficulty = z.infer<typeof questDifficultySchema>;
export type QuestKind = z.infer<typeof questKindSchema>;
export type QuestReason = z.infer<typeof questReasonSchema>;
export type QuestTemplateDocument = z.infer<typeof questTemplateDocumentSchema>;
export type Quest = z.infer<typeof questSchema>;
export type Quests = z.infer<typeof questsSchema>;
export type QuestReplacement = z.infer<typeof questReplacementSchema>;
