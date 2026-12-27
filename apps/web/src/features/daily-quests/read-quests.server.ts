import { type Quests, questsSchema } from "@knit-arcade/contracts";

import { askForPlayer } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";

const TIMEOUT_MS = 1000;

/** The quests of the player of the page that is being rendered. A page never waits long, and the browser asks for what is missing. */
export async function readQuestsOnServer(language: Language): Promise<Quests | undefined> {
  try {
    return await askForPlayer(`/quests?locale=${language}`, {
      schema: questsSchema,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}
