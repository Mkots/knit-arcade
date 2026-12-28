import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { GameSession } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";

import { DATABASE_FILE } from "./addresses.ts";

/** The database behind the API of the tests. */
export async function openDatabase(): Promise<Database> {
  const url = await readFile(DATABASE_FILE, "utf8");
  return createDatabase({ url, onError: () => {} });
}

interface PastSession {
  readonly chargedAt?: Date;
  readonly stake?: number;
  readonly refundReason?: NonNullable<GameSession["refund"]>["reason"];
  readonly effects?: object;
  /** The state of the only continue. */
  readonly continueState?: "applied" | "returned";
}

/** Gives the player a session of Yarn Chase that has ended two minutes after its charge. */
export async function storePastSession(
  email: string,
  {
    chargedAt = new Date("2026-12-27T12:00:00.000Z"),
    stake = 50,
    refundReason,
    effects = {},
    continueState,
  }: PastSession = {},
): Promise<string> {
  await using database = await openDatabase();
  const id = randomUUID();
  const after = (seconds: number): Date => new Date(chargedAt.getTime() + seconds * 1000);
  await database.transaction().execute(async (tx) => {
    const { id: accountId } = await tx
      .selectFrom("platform.account")
      .select("id")
      .where("email_key", "=", email)
      .executeTakeFirstOrThrow();
    const price = stake / 2;
    const spend = stake + (continueState === "applied" ? price : 0);
    await tx
      .insertInto("platform.game_session")
      .values({
        id,
        account_id: accountId,
        start_key: randomUUID(),
        requested: JSON.stringify({ gameId: "yarn-chase", stake, tournamentId: null }),
        game_id: "yarn-chase",
        definition_version: 1,
        module_id: "yarn-chase",
        module_major: 1,
        max_score: 1000,
        min_duration_seconds: 0,
        stake,
        charged_at: chargedAt,
        started_at: after(1),
        instance_id: randomUUID(),
        module_version: "1.0.0",
        lease_until: after(150),
        ended_at: after(120),
        ...(refundReason === undefined
          ? {
              state: "settled",
              result_id: randomUUID(),
              result_digest: randomBytes(32),
              outcome: "completed",
              score: 480,
              performance: 720,
              continues_applied: continueState === "applied" ? 1 : 0,
              duration_ms: 119_000,
              metrics: "{}",
              spend,
              payout: 54,
              effects: JSON.stringify(effects),
            }
          : { state: "refunded", refund_reason: refundReason, refund_amount: spend }),
      })
      .execute();
    if (continueState === undefined) return;
    await tx
      .insertInto("platform.game_session_continue")
      .values({
        session_id: id,
        number: 1,
        purchase_key: randomUUID(),
        price,
        bought_at: after(60),
        state: continueState,
      })
      .execute();
  });
  return id;
}
