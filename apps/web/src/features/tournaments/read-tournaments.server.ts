import {
  type Tournament,
  type TournamentList,
  tournamentListSchema,
  type TournamentListState,
  tournamentSchema,
} from "@knit-arcade/contracts";
import { z } from "zod";

import { createPublicCopy } from "../../public-copy.server.ts";
import { askForVisitor, UnexpectedStatus } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";
import { askPublic } from "../public-content/ask-public.server.ts";

const LIST_TIMEOUT_MS = 1000;
/** The web application waits so long for a tournament, as its contract says. */
const PAGE_TIMEOUT_MS = 5000;
/** The most that one answer has. */
const LARGEST_PAGE = "50";

/** One section of the list, for the page that is being rendered. The browser asks for what is missing. */
export async function readListOnServer(
  state: TournamentListState,
  language: Language,
): Promise<TournamentList | undefined> {
  try {
    return await askForVisitor(`/tournaments?${describeQuestion(state, language)}`, {
      schema: tournamentListSchema,
      timeoutMs: LIST_TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}

const describeQuestion = (state: TournamentListState, locale: Language) =>
  new URLSearchParams({ state, locale });

type TournamentAnswer =
  | { readonly status: "current"; readonly tournament: Tournament }
  | { readonly status: "missing" }
  | { readonly status: "unavailable" };

/** The tournament as it is now for this visitor. It is never kept, because its standings change with every game. */
export async function readTournamentOnServer(
  tournamentId: string,
  language: Language,
): Promise<TournamentAnswer> {
  try {
    const tournament = await askForVisitor(`/tournaments/${tournamentId}?locale=${language}`, {
      schema: tournamentSchema,
      timeoutMs: PAGE_TIMEOUT_MS,
    });
    return { status: "current", tournament };
  } catch (error) {
    if (error instanceof UnexpectedStatus && error.status === 404) return { status: "missing" };
    console.error("The tournament was not read", error);
    return { status: "unavailable" };
  }
}

const idsSchema = z.object({
  tournaments: z.array(z.object({ id: z.string() })),
  nextCursor: z.string().nullable(),
});

const readListed = createPublicCopy({
  read: async () => {
    const lists = await Promise.all([readIds("running"), readIds("scheduled")]);
    // One that starts between both answers is in both.
    return [...new Set(lists.flat())];
  },
  now: Date.now,
});

/** The identifiers of all tournaments whose pages search engines may list. */
export const loadListedTournaments = () => readListed("/tournaments");

async function readIds(state: "running" | "scheduled", cursor?: string): Promise<string[]> {
  const question = new URLSearchParams({
    state,
    limit: LARGEST_PAGE,
    ...(cursor !== undefined && { cursor }),
  });
  const page = await askPublic(`/tournaments?${question}`, idsSchema);
  if (page === undefined) throw new Error("The platform knows no tournaments");
  const ids = page.tournaments.map(({ id }) => id);
  return page.nextCursor === null ? ids : [...ids, ...(await readIds(state, page.nextCursor))];
}
