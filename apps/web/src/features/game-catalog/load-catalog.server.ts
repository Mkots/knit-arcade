import {
  type GameAnswer,
  gameAnswerSchema,
  type GameList,
  gameListSchema,
} from "@knit-arcade/contracts";

import type { PublicAnswer } from "../../public-copy.server.ts";
import type { Language } from "../language/languages.ts";
import { describeLanguage, keepAnswers } from "../public-content/ask-public.server.ts";

const askForGames = keepAnswers(gameListSchema);
const askForGame = keepAnswers(gameAnswerSchema);

/** All games on offer. */
export function loadGames(language: Language): Promise<PublicAnswer<GameList>> {
  return askForGames(`/games?${describeLanguage(language)}`);
}

/** One game for its page. An unknown one is `missing`. */
export function loadGame(gameId: string, language: Language): Promise<PublicAnswer<GameAnswer>> {
  return askForGame(`/games/${encodeURIComponent(gameId)}?${describeLanguage(language)}`);
}
