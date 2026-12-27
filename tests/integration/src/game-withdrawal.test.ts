import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { type Catalog, describeGame, GAME_ORIGIN, startCatalog } from "./game-catalog-support.ts";

let arcade: Catalog;
let id: string;

beforeAll(async () => {
  arcade = await startCatalog();
  // Where a stand-in for the wallet writes that it was charged.
  await sql`create table public.charge (game_id text not null)`.execute(arcade.database);
});
beforeEach(async () => {
  await arcade.clear();
  await sql`truncate public.charge`.execute(arcade.database);
  await arcade.addCategory("arcade");
  id = await arcade.addGame("meteor-rush");
});
afterAll(() => arcade[Symbol.asyncDispose]());

/** Starts a paid session as the module for sessions does: ask first, then charge, in one transaction. */
function startSession(gameId = "meteor-rush", beforeCommit = async () => {}): Promise<string> {
  return arcade.inTransaction(async (tx) => {
    const game = await arcade.catalog.requirePlayableGame(tx, gameId);
    if (game.status === "playable") {
      await sql`insert into public.charge values (${gameId})`.execute(tx);
    }
    await beforeCommit();
    return game.status;
  });
}

async function countCharges(): Promise<number> {
  const { rows } = await sql`select 1 from public.charge`.execute(arcade.database);
  return rows.length;
}

const withdraw = (version: number, state: "hidden" | "retired" = "hidden") =>
  arcade.publishGame(id, version, describeGame("meteor-rush", { state }));

/** Until a connection waits for a lock that another one holds. */
async function expectWaiting(): Promise<void> {
  await vi.waitFor(async () => {
    const { rows } = await sql`select 1 from pg_locks where not granted`.execute(arcade.database);
    expect(rows).toHaveLength(1);
  });
}

function createGate() {
  const { promise, resolve } = Promise.withResolvers<void>();
  const reached = Promise.withResolvers<void>();
  return {
    open: resolve,
    reached: reached.promise,
    hold: async () => {
      reached.resolve();
      await promise;
    },
  };
}

// [test:game-catalog/fr-007#1]
it("refuses a paid session of a game that is not offered before anything is charged", async () => {
  await arcade.inTransaction(async (tx) => {
    expect(await arcade.catalog.requirePlayableGame(tx, "meteor-rush")).toEqual({
      status: "playable",
      gameId: "meteor-rush",
      version: 1,
      module: { id: "meteor-rush", major: 1 },
      maxScore: 2400,
      minDurationSeconds: 115,
    });
  });
  expect(await startSession()).toBe("playable");
  expect(await startSession("unknown")).toBe("not_playable");
  expect(await withdraw(2)).toEqual(["accepted"]);
  expect(await startSession()).toBe("not_playable");
  expect(await withdraw(3, "retired")).toEqual(["accepted"]);
  expect(await startSession()).toBe("not_playable");
  expect(await countCharges()).toBe(1);
});

// [test:game-catalog/fr-007-race#1]
describe("A game is hidden while a paid session is being charged", () => {
  it("lets the session exist if its start came first, and other starts do not wait", async () => {
    const gate = createGate();
    const start = startSession("meteor-rush", gate.hold);
    await gate.reached;
    expect(await startSession()).toBe("playable");

    const withdrawal = withdraw(2);
    await expectWaiting();
    gate.open();
    expect(await start).toBe("playable");
    expect(await withdrawal).toEqual(["accepted"]);
    expect(await startSession()).toBe("not_playable");
    expect(await countCharges()).toBe(2);
  });

  it("charges nothing if the definition came first", async () => {
    const gate = createGate();
    const withdrawal = arcade.inTransaction(async (tx) => {
      const document = describeGame("meteor-rush", { state: "hidden" });
      const applied = await arcade.apply(tx, "game", { id, version: 2, document });
      await gate.hold();
      return applied;
    });
    await gate.reached;

    const start = startSession();
    await expectWaiting();
    gate.open();
    expect(await withdrawal).toEqual({ status: "accepted" });
    expect(await start).toBe("not_playable");
    expect(await countCharges()).toBe(0);
  });
});

// [test:game-catalog/fr-007-open#1]
it("keeps address, rules and limits of the version that an open session started with", async () => {
  const moved = describeGame("meteor-rush", {
    entryUrl: "https://moved.example/",
    module: { id: "meteor-rush", major: 2 },
    maxScore: 9000,
    minDurationSeconds: 5,
  });
  expect(await arcade.publishGame(id, 2, moved)).toEqual(["accepted"]);
  expect(await arcade.publishGame(id, 3, { ...moved, state: "retired" })).toEqual(["accepted"]);

  const read = (version: number) =>
    arcade.inTransaction((tx) => arcade.catalog.gameVersion(tx, "meteor-rush", version));
  expect(await read(1)).toEqual({
    manifest: {
      id: "meteor-rush",
      title: "The game meteor-rush",
      entryUrl: `${GAME_ORIGIN}/meteor-rush/`,
      protocolVersions: [1],
      capabilities: ["diagnostics"],
    },
    module: { id: "meteor-rush", major: 1 },
    maxScore: 2400,
    minDurationSeconds: 115,
  });
  expect(await read(2)).toMatchObject({
    manifest: { entryUrl: "https://moved.example/" },
    module: { major: 2 },
    maxScore: 9000,
  });
  expect(await read(4)).toBeUndefined();
});
