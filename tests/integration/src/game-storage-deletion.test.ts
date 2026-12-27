import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type Browser,
  describeRefusal,
  NOTHING,
  startGameStorage,
} from "./game-storage-fixture.ts";
import { findAccountId, PASSWORD, readDetails } from "./identity/start-identity.ts";

let platform: Awaited<ReturnType<typeof startGameStorage>>;
beforeAll(async () => {
  platform = await startGameStorage();
});
beforeEach(() => platform.setDuringDeletion(() => Promise.resolve()));
afterAll(() => platform[Symbol.asyncDispose]());

describe("The saved games of a player", () => {
  // [test:game-storage/fr-009#1]
  it("are listed, newest first, and one is deleted while the other stays", async () => {
    const player = await platform.createPlayer();
    await platform.saveWell(player, { document: { a: 1 } });
    const savedAt = platform.now().toISOString();
    platform.advance(60_000);
    await platform.saveWell(player, { document: { name: "Zoë" } }, "buttons");
    const buttons = {
      gameId: "buttons",
      title: "The game buttons",
      sizeBytes: 15,
      savedAt: platform.now().toISOString(),
    };
    expect(await platform.list(player)).toEqual([
      buttons,
      { gameId: "yarn", title: "The game yarn", sizeBytes: 7, savedAt },
    ]);

    expect((await platform.remove(player)).status).toBe(204);
    expect(await platform.list(player)).toEqual([buttons]);
    expect(await platform.load(player)).toEqual({ ...NOTHING, revision: 2 });
    expect(await platform.load(player, "buttons")).toMatchObject({ document: { name: "Zoë" } });
    // Nothing is left to delete, so the revision stays.
    expect((await platform.remove(player)).status).toBe(204);
    expect(await platform.load(player)).toMatchObject({ revision: 2 });
    expect(describeRefusal(await platform.remove(player, "unknown"))).toEqual([404, "not_found"]);
  });

  // [test:game-storage/fr-009-stale#1]
  it("do not come back with a save from before the deletion", async () => {
    const player = await platform.createPlayer();
    const open = { document: { a: 1 }, formatVersion: 3, expectedRevision: 1 };
    await platform.saveWell(player, { ...open, expectedRevision: 0 });
    await platform.remove(player);
    const stale = await platform.save(player, open);
    expect(describeRefusal(stale)).toEqual([409, "storage_conflict"]);
    expect(readDetails(stale)).toEqual({ current: { ...NOTHING, revision: 2 } });
    expect(await platform.list(player)).toEqual([]);

    // The format starts anew, and an old copy is still refused.
    const restarted = { document: { a: 2 }, formatVersion: 1, expectedRevision: 2 };
    expect(await platform.saveWell(player, restarted)).toBe(3);
    expect(describeRefusal(await platform.save(player, open))).toEqual([409, "storage_conflict"]);
    expect(await platform.load(player)).toMatchObject({ document: { a: 2 }, formatVersion: 1 });
  });
});

const deleteAccount = ({ token }: Browser) =>
  platform.send("POST", "/v1/account/delete", { token, body: { currentPassword: PASSWORD } });

const countRows = async (accountId: string): Promise<number> => {
  const rows = await platform.database
    .selectFrom("platform.saved_game")
    .select("game_id")
    .where("account_id", "=", accountId)
    .execute();
  return rows.length;
};

describe("An account with saved games", () => {
  // [test:game-storage/fr-011#1]
  it("exports every document, and takes all of them along when it is deleted", async () => {
    const player = await platform.createPlayer();
    const accountId = await findAccountId(platform.database, player.email);
    await platform.addGame("hat");
    await platform.saveWell(player, { document: { a: 1 }, formatVersion: 7 });
    await platform.saveWell(player, { document: { b: [2] } }, "buttons");
    await platform.saveWell(player, { document: { c: 3 } }, "hat");
    await platform.remove(player, "hat");

    const answer = await platform.send("POST", "/v1/account/export", { token: player.token });
    const savedAt = platform.now().toISOString();
    expect(answer.body).toMatchObject({
      modules: {
        savedGames: [
          { gameId: "buttons", formatVersion: 1, revision: 1, savedAt, document: { b: [2] } },
          { gameId: "yarn", formatVersion: 7, revision: 1, savedAt, document: { a: 1 } },
        ],
      },
    });

    expect(await countRows(accountId)).toBe(3);
    expect((await deleteAccount(player)).status).toBe(204);
    expect(await countRows(accountId)).toBe(0);
  });

  // [test:game-storage/fr-011-race#1]
  it("keeps nothing of a save that arrives while it is being deleted", async () => {
    const player = await platform.createPlayer();
    const accountId = await findAccountId(platform.database, player.email);
    await platform.saveWell(player, { document: { a: 1 } });
    let late: ReturnType<typeof platform.save> | undefined;
    platform.setDuringDeletion(async () => {
      late = platform.save(player, { document: { a: 2 }, expectedRevision: 1 });
      // The save has found the lock of the deletion.
      await vi.waitFor(
        async () => {
          const { rows } = await sql`
            select from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`.execute(
            platform.database,
          );
          expect(rows).toHaveLength(1);
        },
        { timeout: 10_000, interval: 20 },
      );
    });
    expect((await deleteAccount(player)).status).toBe(204);
    const answer = await late;
    expect(answer && describeRefusal(answer)).toEqual([401, "sign_in_required"]);
    expect(await countRows(accountId)).toBe(0);
  });
});
