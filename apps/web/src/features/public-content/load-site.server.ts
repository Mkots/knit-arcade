import { type Site, siteSchema } from "@knit-arcade/contracts";

import type { PublicAnswer } from "../../public-copy.server.ts";
import type { Language } from "../language/languages.ts";
import { describeLanguage, keepAnswers } from "./ask-public.server.ts";

/** Every page waits for it, and works without it. */
const TIMEOUT_MS = 1000;

const askForSite = keepAnswers(siteSchema, TIMEOUT_MS);

/** What every page may show. It contains nothing about a player. */
export function loadSite(language: Language): Promise<PublicAnswer<Site>> {
  return askForSite(`/site?${describeLanguage(language)}`);
}
