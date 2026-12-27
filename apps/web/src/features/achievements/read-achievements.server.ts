import { type AchievementList, achievementListSchema } from "@knit-arcade/contracts";

import { askForVisitor } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";

const TIMEOUT_MS = 1000;

/** The list for the visitor of the page that is being rendered. A page never waits long, and the browser asks for what is missing. */
export async function readAchievementsOnServer(
  language: Language,
): Promise<AchievementList | undefined> {
  try {
    return await askForVisitor(`/achievements?locale=${language}`, {
      schema: achievementListSchema,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}
