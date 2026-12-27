import { seasonAnswerSchema } from "@knit-arcade/contracts";

import { describeFreshness } from "../../public-page.ts";
import type { Language } from "../language/languages.ts";
import { askPublic, describeLanguage } from "../public-content/ask-public.server.ts";
import { SEASON_TIMEOUT_MS, shareableSeconds } from "./page-age.ts";
import type { InitialSeason } from "./season-query.ts";

/**
 * Reads the running season for the page that is being rendered, and says how long others may keep this page. The server keeps no
 * copy of the answer, because its clock decides when the season is over.
 */
export async function readSeasonOnServer(language: Language): Promise<InitialSeason> {
  try {
    const answer = await askPublic(`/season?${describeLanguage(language)}`, seasonAnswerSchema, {
      timeoutMs: SEASON_TIMEOUT_MS,
    });
    if (answer === undefined) throw new Error("The platform knows no season");
    describeFreshness("current", shareableSeconds(answer));
    return { status: "current", answer };
  } catch (error) {
    console.error("The season was not read", error);
    describeFreshness("unavailable");
    return { status: "unavailable" };
  }
}
