import type { Quest, QuestReplacement, Quests } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { chooseText } from "../../localized-text.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, readLocale, requirePlayer } from "../../requests.ts";
import { startOfNextDay, toDay } from "../../utc-day.ts";
import { XP_AMOUNTS } from "../progression/index.ts";
import { defaultText, FIRST_STEPS_TEXTS } from "./default-templates.ts";
import type { DailyQuestsOptions } from "./dependencies.ts";
import { advanceDay, ensureDay, exchangeWithdrawn } from "./quest-day.ts";
import { replaceQuest } from "./replace-quest.ts";
import { byDifficulty, QUEST_STITCHES } from "./rules.ts";
import { findDay, findQuests, readTemplates, type StoredQuest } from "./store.ts";

const sessionSchema = z.uuid().toLowerCase().optional();

const REFUSALS = {
  not_found: "The player has no such quest",
  quest_completed: "The quest is completed",
  quest_day_over: "The quest belongs to another day",
  replacement_used: "The replacement of this day is used",
  no_other_quest: "No other quest is possible",
  idempotency_conflict: "The key belongs to another quest",
} as const;

/** What a browser may ask about the quests of its player. */
export function createQuestRoutes(options: DailyQuestsOptions): Hono<ApiEnvironment> {
  const { database, clock, requireActiveAccount } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/quests", async (context) => {
    const { accountId } = requirePlayer(context);
    const session = sessionSchema.safeParse(context.req.query("gameSessionId"));
    if (!session.success) {
      throw new Refusal(400, "invalid_request", "The session has to be a UUID");
    }
    const locale = readLocale(context);
    const answer = await database.transaction().execute(async (tx): Promise<Quests> => {
      await requireActiveAccount(tx, accountId);
      // Read only now. Whoever waited for the lock may have waited over midnight.
      const now = clock();
      const player = { accountId, day: toDay(now) };
      let quests: StoredQuest[];
      if (session.data === undefined) {
        await ensureDay(tx, options, player);
        await advanceDay(tx, options, player);
        quests = await exchangeWithdrawn(tx, options, player);
      } else {
        quests = await findQuests(tx, { accountId, completedBy: session.data });
      }
      const day = await findDay(tx, accountId, player);
      return {
        day: player.day,
        endsAt: startOfNextDay(now),
        serverTime: now.toISOString(),
        replacementAvailable: day !== undefined && day.replacement === undefined,
        quests: await presentQuests(tx, options, quests.toSorted(byDifficulty), locale),
      };
    });
    return context.json(answer);
  });

  routes.post("/quests/:id/replace", async (context) => {
    const questId = z.uuid().toLowerCase().safeParse(context.req.param("id"));
    const key = readIdempotencyKey(context);
    if (!questId.success) throw new Refusal(400, "invalid_request", "The quest has to be a UUID");
    const { accountId } = requirePlayer(context);
    const locale = readLocale(context);
    const { result, shown } = await database.transaction().execute(async (tx) => {
      const order = { accountId, questId: questId.data, key };
      const replaced = await replaceQuest(tx, options, order);
      const quests = replaced.status === "replaced" ? [replaced.quest] : [];
      return { result: replaced, shown: await presentQuests(tx, options, quests, locale) };
    });
    // Only after the commit, which may have stored a completion.
    if (result.status === "refused") {
      const { code } = result;
      throw new Refusal(code === "not_found" ? 404 : 409, code, REFUSALS[code]);
    }
    const [quest] = shown;
    if (quest === undefined) throw new Error("The new quest is missing");
    if (result.isRepeated) context.header("idempotent-replay", "true");
    return context.json({ replacedQuestId: questId.data, quest } satisfies QuestReplacement);
  });

  return routes;
}

/** Quests as a browser gets them, in one language. */
// [impl:daily-quests/fr-017#1]
async function presentQuests(
  tx: Transaction,
  { gameTitles }: Pick<DailyQuestsOptions, "gameTitles">,
  quests: readonly StoredQuest[],
  locale: string,
): Promise<Quest[]> {
  if (quests.length === 0) return [];
  const templates = new Map((await readTemplates(tx)).map(({ kind, text }) => [kind, text]));
  const titles = await gameTitles(
    tx,
    quests.flatMap(({ gameId }) => gameId ?? []),
  );
  return quests.map(({ id, day, difficulty, kind, gameId, reason, target, progress, ...quest }) => {
    const text =
      reason === "first_steps"
        ? FIRST_STEPS_TEXTS[difficulty]
        : (templates.get(kind) ?? defaultText(kind));
    const title = gameId === null ? undefined : titles.get(gameId)?.title;
    return {
      id,
      day,
      difficulty,
      kind,
      text: chooseText(text, locale),
      game:
        gameId === null
          ? null
          : { id: gameId, title: title === undefined ? gameId : chooseText(title, locale) },
      target,
      progress,
      state: quest.state === "completed" ? "completed" : "open",
      reason,
      reward: { stitches: QUEST_STITCHES[difficulty], xp: XP_AMOUNTS.quest },
      completedAt: quest.completedAt?.toISOString() ?? null,
    };
  });
}
