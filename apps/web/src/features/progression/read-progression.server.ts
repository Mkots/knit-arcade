import { type Progression, progressionSchema } from "@knit-arcade/contracts";

import { askForPlayer } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";

const TIMEOUT_MS = 1000;

/** The progress of the player of the page that is being rendered. A page never waits long, and the browser asks for what is missing. */
export async function readProgressionOnServer(
  language: Language,
): Promise<Progression | undefined> {
  try {
    return await askForPlayer(`/progression?locale=${language}`, {
      schema: progressionSchema,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}
