import { afterAll, beforeAll, expect, it } from "vitest";

import { describeRefusal, fill, startGameStorage } from "./game-storage-fixture.ts";

let platform: Awaited<ReturnType<typeof startGameStorage>>;
beforeAll(async () => {
  platform = await startGameStorage();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:game-storage/fr-007#1]
it("A sixth save at the same instant is refused, and one is accepted every 2 seconds after it", async () => {
  const player = await platform.createPlayer();
  let revision = 0;
  const save = async () => {
    const answer = await platform.save(player, {
      document: { revision },
      expectedRevision: revision,
    });
    if (answer.status === 200) revision += 1;
    return answer;
  };
  for (let count = 0; count < 5; count += 1) {
    // oxlint-disable-next-line no-await-in-loop -- each save needs the revision of the one before
    expect((await save()).status).toBe(200);
  }
  const sixth = await save();
  expect(describeRefusal(sixth)).toEqual([429, "rate_limited"]);
  expect(sixth.headers.get("retry-after")).toBe("2");
  expect(await platform.load(player)).toMatchObject({ revision: 5, document: { revision: 4 } });
  // Another game and another player have places of their own.
  await platform.saveWell(player, { document: {} }, "buttons");
  await platform.saveWell(await platform.createPlayer(), { document: {} });

  platform.advance(1500);
  expect((await save()).headers.get("retry-after")).toBe("1");
  platform.advance(500);
  expect((await save()).status).toBe(200);
  expect((await save()).status).toBe(429);
});

// [test:game-storage/sc-002#1]
it("The largest document is saved and loaded within 1 second", async () => {
  const player = await platform.createPlayer();
  const document = fill(65_536);
  const startedAt = performance.now();
  await platform.saveWell(player, { document });
  const loaded = await platform.load(player);
  expect(performance.now() - startedAt).toBeLessThan(1000);
  expect(loaded.document).toEqual(document);
});
