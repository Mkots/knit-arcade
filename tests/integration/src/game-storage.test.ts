import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Browser,
  describeRefusal,
  fill,
  nest,
  NOTHING,
  startGameStorage,
} from "./game-storage-fixture.ts";
import { readDetails } from "./identity/start-identity.ts";

let platform: Awaited<ReturnType<typeof startGameStorage>>;
beforeAll(async () => {
  platform = await startGameStorage();
});
afterAll(() => platform[Symbol.asyncDispose]());

describe("A saved document", () => {
  // [test:game-storage/fr-001#1]
  it("is saved in one browser and loaded in another one", async () => {
    const player = await platform.createPlayer();
    const document = { runs: 4, names: ["Purl", "Zoë"], nested: { empty: null, zero: "\u0000" } };
    await platform.saveWell(player, { document, formatVersion: 3 });
    await platform.saveWell(player, { document: { other: true } }, "buttons");

    const elsewhere = await platform.openElsewhere(player);
    expect(await platform.load(elsewhere)).toEqual({
      revision: 1,
      formatVersion: 3,
      document,
      savedAt: platform.now().toISOString(),
    });
    expect(await platform.load(elsewhere, "buttons")).toMatchObject({ document: { other: true } });
    expect(await platform.list(elsewhere)).toHaveLength(2);
  });

  // [test:game-storage/fr-001-refused#1]
  it("is refused without signing in, and is never that of somebody else", async () => {
    const owner = await platform.createPlayer();
    await platform.saveWell(owner, { document: { secret: "mine" } });
    for (const [method, path] of [
      ["GET", "/v1/game-storage"],
      ["GET", "/v1/game-storage/yarn"],
      ["PUT", "/v1/game-storage/yarn"],
      ["DELETE", "/v1/game-storage/yarn"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one request after the other is easier to read in a log
      const answer = await platform.send(method, path, method === "PUT" ? { body: {} } : {});
      expect(describeRefusal(answer)).toEqual([401, "sign_in_required"]);
      expect(answer.headers.get("cache-control")).toBe("private, no-store");
    }

    const other = await platform.createPlayer();
    expect(await platform.load(other)).toEqual(NOTHING);
    expect(await platform.list(other)).toEqual([]);
    await platform.saveWell(other, { document: { secret: "theirs" } });
    expect((await platform.remove(other)).status).toBe(204);
    expect(await platform.load(owner)).toMatchObject({ document: { secret: "mine" } });
  });

  // [test:game-storage/fr-002#1]
  it("is missing at the first load, which is no error", async () => {
    const player = await platform.createPlayer();
    expect(await platform.load(player)).toEqual(NOTHING);
    await platform.saveWell(player, { document: {} });
    await platform.remove(player);
    expect(await platform.load(player)).toEqual({ ...NOTHING, revision: 2 });
  });

  // [test:game-storage/fr-003#1]
  it("is replaced as a whole by a save with the current revision, and by no other", async () => {
    const player = await platform.createPlayer();
    expect(await platform.saveWell(player, { document: { a: 1, b: 2 } })).toBe(1);
    platform.advance(1000);
    const second = await platform.save(player, {
      document: { b: 3 },
      formatVersion: 2,
      expectedRevision: 1,
    });
    const savedAt = platform.now().toISOString();
    expect(second.body).toEqual({ revision: 2, savedAt });

    const current = { revision: 2, formatVersion: 2, document: { b: 3 }, savedAt };
    for (const expectedRevision of [0, 1, 3]) {
      // oxlint-disable-next-line no-await-in-loop -- each one sees the state after the one before
      const late = await platform.save(player, {
        document: { c: 4 },
        formatVersion: 2,
        expectedRevision,
      });
      expect(describeRefusal(late)).toEqual([409, "storage_conflict"]);
      expect(readDetails(late)).toEqual({ current });
      platform.advance(2000);
    }
    expect(await platform.load(player)).toEqual(current);
  });
});

describe("The size and shape of a document", () => {
  let player: Browser;
  beforeAll(async () => {
    player = await platform.createPlayer();
    await platform.saveWell(player, { document: { kept: true } });
  });

  /** Tries to save the document, makes sure that nothing has changed, and returns the refusal. */
  const refuse = async (document: unknown): Promise<[number, string]> => {
    platform.advance(2000);
    const answer = await platform.save(player, { document, expectedRevision: 1 });
    expect(await platform.load(player)).toMatchObject({ revision: 1, document: { kept: true } });
    return describeRefusal(answer);
  };

  // [test:game-storage/fr-005-large#1]
  it("may not have 65 537 bytes", async () => {
    expect(await refuse(fill(65_537))).toEqual([413, "storage_too_large"]);
    // Fewer letters, but as many bytes.
    expect(await refuse({ a: "ü".repeat(32_765) })).toEqual([413, "storage_too_large"]);
    // More than the body of a request may have.
    expect(await refuse(fill(140_000))).toEqual([413, "storage_too_large"]);
  });

  // [test:game-storage/fr-005-shape#1]
  it("may not be a list, a text or something else that is no object", async () => {
    for (const document of [[], [{}], "text", 5, null, undefined]) {
      // oxlint-disable-next-line no-await-in-loop
      expect(await refuse(document)).toEqual([400, "invalid_request"]);
    }
  });

  // [test:game-storage/fr-005-depth#1]
  it("may not have 33 levels", async () => {
    expect(await refuse(nest(33))).toEqual([400, "invalid_request"]);
    expect(await refuse({ list: [nest(31)] })).toEqual([400, "invalid_request"]);
  });

  it("needs a format version and a revision", async () => {
    for (const fields of [
      { formatVersion: 0 },
      { formatVersion: 1_000_001 },
      { formatVersion: 1.5 },
      { expectedRevision: -1 },
    ]) {
      platform.advance(2000);
      // oxlint-disable-next-line no-await-in-loop
      const answer = await platform.save(player, { document: {}, expectedRevision: 1, ...fields });
      expect(describeRefusal(answer)).toEqual([400, "invalid_request"]);
    }
    expect(await platform.load(player)).toMatchObject({ revision: 1 });
  });

  // [test:game-storage/fr-005#1]
  it("may have exactly 65 536 bytes and 32 levels", async () => {
    platform.advance(10_000);
    const largest = fill(65_536);
    await platform.saveWell(player, { document: largest, expectedRevision: 1 });
    expect((await platform.load(player)).document).toEqual(largest);
    // White space and escapes of the request do not count.
    const wide = `{"document":{"a":"${String.raw`\u0061`.repeat(20_000)}"} ,  "formatVersion":1,"expectedRevision":2}`;
    expect(Buffer.byteLength(wide)).toBeGreaterThan(65_536);
    const answer = await platform.send("PUT", "/v1/game-storage/yarn", {
      token: player.token,
      body: JSON.parse(wide),
    });
    expect(answer.status).toBe(200);
    await platform.saveWell(player, { document: nest(32), expectedRevision: 3 });
    expect((await platform.load(player)).document).toEqual(nest(32));
  });
});

// [test:game-storage/fr-008#1]
it("Only a published or hidden game with the capability can save and load", async () => {
  const player = await platform.createPlayer();
  const change = await platform.addGame("scarf");
  await platform.addGame("plain", { capabilities: ["diagnostics", "play"] });
  await platform.saveWell(player, { document: { rows: 1 } }, "scarf");

  await change({ state: "hidden" });
  await platform.saveWell(player, { document: { rows: 2 }, expectedRevision: 1 }, "scarf");
  expect(await platform.load(player, "scarf")).toMatchObject({ document: { rows: 2 } });

  await change({ state: "retired" });
  for (const gameId of ["scarf", "plain", "unknown"]) {
    const path = `/v1/game-storage/${gameId}`;
    // oxlint-disable-next-line no-await-in-loop
    const loaded = await platform.send("GET", path, { token: player.token });
    expect(describeRefusal(loaded)).toEqual([404, "not_found"]);
    // oxlint-disable-next-line no-await-in-loop
    const saved = await platform.save(player, { document: {}, expectedRevision: 2 }, gameId);
    expect(describeRefusal(saved)).toEqual([404, "not_found"]);
  }
  // The document is still there, and the player can see and delete it.
  expect(await platform.list(player)).toMatchObject([{ gameId: "scarf", sizeBytes: 10 }]);
  expect((await platform.remove(player, "scarf")).status).toBe(204);
  expect(await platform.list(player)).toEqual([]);
});
