import { randomUUID, randomUUIDv7 } from "node:crypto";

import { afterAll, beforeAll, expect, it } from "vitest";

import { METEOR, startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

const PARTICIPANTS = 1000;
const ATTEMPTS = 10_000;
const LIMIT_MS = 30_000;
/** So many rows fit into one statement. */
const CHUNK = 1000;

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const chunk = <Item>(items: readonly Item[]): Item[][] =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, index) =>
    items.slice(index * CHUNK, (index + 1) * CHUNK),
  );

// [test:tournaments/sc-003#1]
it("1000 participants with 10 000 attempts are finalized", async () => {
  const id = await platform.open();
  const { database, clock, wallet, run } = platform;
  const players: string[] = [];
  for (let index = 0; index < PARTICIPANTS; index += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    const accountId = await platform.createPlayer();
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    await run(async (tx) => {
      await tx
        .insertInto("platform.tournament_entry")
        .values({
          id: randomUUIDv7(),
          tournament_id: id,
          account_id: accountId,
          paid_beads: 100,
          entered_at: clock(),
          operation_key: randomUUID(),
        })
        .execute();
      await wallet.post(tx, {
        key: `tournament:${id}:entry:${accountId}`,
        kind: "tournament_entry",
        reference: { type: "tournament", id },
        postings: [
          { side: "player", accountId, currency: "beads", amount: -100 },
          { side: "escrow", tournamentId: id, currency: "beads", amount: 100 },
        ],
      });
    });
    players.push(accountId);
  }
  const rows = Array.from({ length: ATTEMPTS }, (_, index) => ({
    game_session_id: randomUUIDv7(),
    tournament_id: id,
    account_id: players[index % PARTICIPANTS] ?? "",
    game_id: METEOR,
    charged_at: clock(),
    performance: (index * 7919) % 1001,
  }));
  for (const part of chunk(rows)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    await database.insertInto("platform.tournament_attempt").values(part).execute();
  }
  await platform.moveToEnd(id);

  const startedAt = performance.now();
  await platform.module.close();
  const took = performance.now() - startedAt;
  expect(took).toBeLessThan(LIMIT_MS);
  const results = await platform.readResults(id);
  expect(results).toHaveLength(PARTICIPANTS);
  expect(results.slice(0, 4).map(({ prize }) => prize)).toEqual([50_000, 30_000, 20_000, 0]);
  expect(await platform.readPool(id)).toBe(0);
  const [report] = await platform.readReports(id);
  expect(report?.payload.ranked).toHaveLength(PARTICIPANTS);
});
