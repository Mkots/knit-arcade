import { afterAll, beforeAll, expect, it } from "vitest";

import { describeRefusal, startGameStorage } from "./game-storage-fixture.ts";
import { readDetails } from "./identity/start-identity.ts";

let platform: Awaited<ReturnType<typeof startGameStorage>>;
beforeAll(async () => {
  platform = await startGameStorage();
});
afterAll(() => platform[Symbol.asyncDispose]());

const first = { document: { runs: 1 }, expectedRevision: 0 };

// [test:game-storage/fr-004#1]
it("A save whose answer was lost is repeated, and gets the first answer", async () => {
  const player = await platform.createPlayer();
  const lost = await platform.save(player, first);
  platform.advance(4000);
  const repeated = await platform.save(player, first);
  expect(repeated.status).toBe(200);
  expect(repeated.body).toEqual(lost.body);
  expect(await platform.load(player)).toMatchObject({ revision: 1, document: { runs: 1 } });
  // Something else in one of the three parts is no repetition.
  for (const change of [{ document: { runs: 2 } }, { formatVersion: 2 }]) {
    // oxlint-disable-next-line no-await-in-loop
    const other = await platform.save(player, { ...first, ...change });
    expect(describeRefusal(other)).toEqual([409, "storage_conflict"]);
  }
});

// [test:game-storage/fr-004-late#1]
it("A repeated save after another device has saved is a conflict", async () => {
  const player = await platform.createPlayer();
  await platform.saveWell(player, first);
  const elsewhere = await platform.openElsewhere(player);
  // Even if the other device saved the same content.
  await platform.saveWell(elsewhere, { ...first, expectedRevision: 1 });
  const late = await platform.save(player, first);
  expect(describeRefusal(late)).toEqual([409, "storage_conflict"]);
  expect(readDetails(late)).toMatchObject({ current: { revision: 2 } });
});

// [test:game-storage/fr-006#1]
it("An older version of a game cannot replace a newer format", async () => {
  const player = await platform.createPlayer();
  await platform.saveWell(player, { ...first, formatVersion: 3 });
  const old = await platform.save(player, {
    document: { runs: 9 },
    formatVersion: 2,
    expectedRevision: 1,
  });
  expect(describeRefusal(old)).toEqual([409, "storage_format_outdated"]);
  expect(await platform.load(player)).toMatchObject({
    revision: 1,
    formatVersion: 3,
    document: { runs: 1 },
  });
  await platform.saveWell(player, { document: {}, formatVersion: 4, expectedRevision: 1 });
});

// [test:game-storage/fr-006-order#1]
it("A wrong revision together with an older format is a conflict", async () => {
  const player = await platform.createPlayer();
  await platform.saveWell(player, { ...first, formatVersion: 3 });
  const old = await platform.save(player, {
    document: { runs: 9 },
    formatVersion: 2,
    expectedRevision: 0,
  });
  expect(describeRefusal(old)).toEqual([409, "storage_conflict"]);
  expect(readDetails(old)).toMatchObject({ current: { revision: 1, formatVersion: 3 } });
});
