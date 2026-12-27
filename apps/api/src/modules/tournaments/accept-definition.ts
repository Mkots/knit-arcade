import type { Reason, TournamentDocument } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";

import {
  type Applied,
  createPermanentKind,
  type Definition,
  type DefinitionKind,
} from "../administration/index.ts";
import type { PublishedGame } from "../game-catalog/index.ts";
import { tournamentDefinitionSchema } from "./definition.ts";
import { lockTournament, type TournamentRow } from "./tables.ts";

interface Surroundings {
  readonly clock: () => Date;
  readonly publishedGames: (tx: Database) => Promise<readonly Pick<PublishedGame, "id">[]>;
}

/** The kind `tournament`. It only uses the transaction that it gets. */
export function createTournamentKind(surroundings: Surroundings): DefinitionKind {
  return createPermanentKind({
    kind: "tournament",
    schema: tournamentDefinitionSchema,
    apply: (tx, definition) => applyTournament(tx, definition, surroundings),
  });
}

const RULES = ["kind", "gameIds", "startsAt", "endsAt", "entryBeads"] as const;
type Rule = (typeof RULES)[number];

/** Accepts a version as a whole, or says what is wrong with it and changes nothing. */
async function applyTournament(
  tx: Transaction,
  { id, document }: Definition<TournamentDocument>,
  { clock, publishedGames }: Surroundings,
): Promise<Applied> {
  // Waits for the entries that are being paid, and keeps new ones waiting.
  const before = await lockTournament(tx, id, "update");
  // Read after the lock, so that nothing begins while this waits.
  const now = clock();
  if (before?.state === "cancelled") {
    return refuse("", "not_changeable", "The tournament was cancelled");
  }
  const changed = RULES.filter((rule) => isChanged(rule, document, before?.document));
  if (before !== undefined && changed.length > 0 && (await isFixed(tx, before))) {
    return { status: "refused", reasons: changed.map(describeFixed) };
  }
  const hasNewWindow = changed.includes("startsAt") || changed.includes("endsAt");
  if (hasNewWindow && new Date(document.startsAt) <= now) {
    return refuse("startsAt", "starts_in_the_past", "The window has to begin later than now");
  }
  if (changed.includes("gameIds")) {
    const reasons = findUnknownGames(document, await publishedGames(tx));
    if (reasons.length > 0) return { status: "refused", reasons };
  }
  await store(tx, { id, document, now, hasNewGames: changed.includes("gameIds") });
  return { status: "accepted" };
}

const refuse = (field: string, code: string, message: string): Applied => ({
  status: "refused",
  reasons: [{ field, code, message }],
});

function isChanged(
  rule: Rule,
  document: TournamentDocument,
  before: TournamentDocument | undefined,
): boolean {
  // Texts of instants have one form, and the order of the games is what players see.
  return JSON.stringify(document[rule]) !== JSON.stringify(before?.[rule]);
}

/** Players paid for these rules. Without an entry, they are fixed as soon as the tournament is being closed. */
// [impl:tournaments/fr-003#1]
async function isFixed(tx: Transaction, { id, state }: TournamentRow): Promise<boolean> {
  if (state !== "open") return true;
  const entry = await tx
    .selectFrom("platform.tournament_entry")
    .select("id")
    .where("tournament_id", "=", id)
    .limit(1)
    .executeTakeFirst();
  return entry !== undefined;
}

const describeFixed = (field: Rule): Reason => ({
  field,
  code: "not_changeable",
  message: "Only texts and the picture can change after the first entry",
});

function findUnknownGames(
  { gameIds }: TournamentDocument,
  published: readonly Pick<PublishedGame, "id">[],
): Reason[] {
  const known = new Set(published.map(({ id }) => id));
  return gameIds.flatMap((gameId, index) => {
    if (known.has(gameId)) return [];
    const message = `The game ${gameId} is not published`;
    return [{ field: `gameIds.${index}`, code: "unknown_reference", message }];
  });
}

interface Accepted {
  readonly id: string;
  readonly document: TournamentDocument;
  readonly now: Date;
  readonly hasNewGames: boolean;
}

async function store(tx: Transaction, { id, document, now, hasNewGames }: Accepted): Promise<void> {
  const row = {
    definition: JSON.stringify(document),
    kind: document.kind,
    entry_beads: document.entryBeads,
    starts_at: document.startsAt,
    ends_at: document.endsAt,
  };
  await tx
    .insertInto("platform.tournament")
    .values({ id, ...row, state: "open", accepted_at: now })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
  if (!hasNewGames) return;
  // Nobody has played them, because there is no entry.
  await tx.deleteFrom("platform.tournament_game").where("tournament_id", "=", id).execute();
  await tx
    .insertInto("platform.tournament_game")
    .values(
      document.gameIds.map((gameId, index) => ({
        tournament_id: id,
        game_id: gameId,
        position: index + 1,
      })),
    )
    .execute();
}
