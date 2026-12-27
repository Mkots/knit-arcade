import {
  type GameAnswer,
  gameAnswerSchema,
  type GameList,
  gameListSchema,
} from "@knit-arcade/contracts";
import type { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import { createPublicCopy, type PublicAnswer } from "../../public-copy.server.ts";
import type { Language } from "../language/languages.ts";

const TIMEOUT_MS = 5000;

const askForGames = createCopy(gameListSchema);
const askForGame = createCopy(gameAnswerSchema);

/** All games on offer. */
export function loadGames(language: Language): Promise<PublicAnswer<GameList>> {
  return askForGames(`/games?${describeLanguage(language)}`);
}

/** One game for its page. An unknown one is `missing`. */
export function loadGame(gameId: string, language: Language): Promise<PublicAnswer<GameAnswer>> {
  return askForGame(`/games/${encodeURIComponent(gameId)}?${describeLanguage(language)}`);
}

const describeLanguage = (language: Language) => new URLSearchParams({ locale: language });

function createCopy<Value>(schema: z.ZodType<Value>) {
  return createPublicCopy({
    read: (address) => readPublic(address, schema),
    now: Date.now,
    onOutdated: (ageSeconds) => console.warn("catalog copy used", { ageSeconds }),
  });
}

async function readPublic<Value>(
  address: string,
  schema: z.ZodType<Value>,
): Promise<Value | undefined> {
  const { apiInternalUrl, gatewayKey } = readWebConfig();
  const response = await fetch(new URL(`/v1${address}`, apiInternalUrl), {
    // Nothing about the visitor, because the answer is for everybody.
    headers: { accept: "application/json", "x-gateway-key": gatewayKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`The platform answered ${response.status}`);
  return schema.parse(await response.json());
}
