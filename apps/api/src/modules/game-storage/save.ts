import type { SavedAnswer } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { checkDocument, saveSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

import { Refusal } from "../../refusal.ts";
import { decideSave } from "./decide-save.ts";
import { type GameTitles, requireSavingGame } from "./games.ts";
import { describeDocument, readStored } from "./load.ts";
import type { SaveRate } from "./save-rate.ts";

export interface SaveDependencies {
  readonly clock: () => Date;
  readonly rate: SaveRate;
  readonly gameTitles: GameTitles;
  /** Locks the account until the end of the transaction. */
  readonly requireActiveAccount: (tx: Transaction, accountId: string) => Promise<unknown>;
}

interface SaveRequest {
  readonly accountId: string;
  readonly gameId: string;
  /** As it was sent. Nobody has looked at it yet. */
  readonly body: unknown;
}

const requestSchema = saveSchema.extend({
  // `checkDocument` decides. The schema would copy the content.
  document: z.unknown(),
});

/** Replaces the document of a player for a game. All saves of a player wait for each other at the lock of the account. */
// [impl:game-storage/fr-003#1]
export async function saveDocument(
  tx: Transaction,
  { clock, rate, gameTitles, requireActiveAccount }: SaveDependencies,
  { accountId, gameId, body }: SaveRequest,
): Promise<SavedAnswer> {
  await requireActiveAccount(tx, accountId);
  await requireSavingGame(tx, gameTitles, gameId);
  const waitMs = rate.take(accountId, gameId);
  if (waitMs > 0) {
    throw new Refusal(429, "rate_limited", "Too many saves", {
      retryAfterSeconds: Math.ceil(waitMs / 1000),
    });
  }
  const { expectedRevision, formatVersion, content } = readRequest(body);

  const stored = await readStored(tx, accountId, gameId);
  switch (decideSave(stored, { expectedRevision, formatVersion, content })) {
    case "conflict":
      throw new Refusal(409, "storage_conflict", "The document has another revision", {
        details: { current: describeDocument(stored) },
      });
    case "outdated":
      throw new Refusal(409, "storage_format_outdated", "The document has a newer format");
    case "repeated":
      return describeSave(stored.revision, stored.savedAt);
    case "saved":
  }

  const savedAt = clock();
  const revision = stored.revision + 1;
  const row = { revision, format_version: formatVersion, content, saved_at: savedAt };
  const { numInsertedOrUpdatedRows } = await tx
    .insertInto("platform.saved_game")
    .values({ account_id: accountId, game_id: gameId, ...row })
    .onConflict((conflict) =>
      conflict
        .columns(["account_id", "game_id"])
        .doUpdateSet(row)
        .where("platform.saved_game.revision", "=", stored.revision),
    )
    .executeTakeFirstOrThrow();
  if (numInsertedOrUpdatedRows !== 1n) throw new Error("A save did not wait for the one before");
  return describeSave(revision, savedAt);
}

function readRequest(body: unknown) {
  const request = requestSchema.safeParse(body);
  if (!request.success) throw invalid("The fields of the save are not valid");
  const { document, ...fields } = request.data;
  switch (checkDocument(document)) {
    case "valid":
      return { ...fields, content: JSON.stringify(document) };
    case "invalid":
      throw invalid("The document is not a JSON object with at most 32 levels");
    case "too_large":
      throw tooLarge();
  }
}

function describeSave(revision: number, savedAt: Date | null): SavedAnswer {
  if (savedAt === null) throw new Error("A document that was saved has no time");
  return { revision, savedAt: savedAt.toISOString() };
}

export function invalid(message: string): Refusal {
  return new Refusal(400, "invalid_request", message);
}

export function tooLarge(): Refusal {
  return new Refusal(413, "storage_too_large", "The document is too large");
}
