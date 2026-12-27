import { randomUUID } from "node:crypto";

import type { LedgerEntry } from "@knit-arcade/api/wallet";
import { checkProperty } from "@knit-arcade/properties";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startWallet, type TestWallet } from "../wallet/fixture.ts";
import { findBreaches } from "./invariants.ts";
import { carryOut, type Expected, operations, PLAYERS } from "./operations.ts";

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Plays generated sequences with new players, and looks at all rules after each operation. */
function checkEconomy(name: string, post: (entry: LedgerEntry) => Promise<unknown>) {
  return checkProperty(name, { arbitrary: operations }, async (sequence, clock) => {
    platform.clock.moveTo(clock());
    const players: { id: string; expected: Expected }[] = [];
    while (players.length < PLAYERS) {
      const expected = { beads: 1000, stitches: 0, isClosed: false, hasBonus: false };
      players.push({ id: await platform.createPlayer(), expected });
    }
    const ids = players.map(({ id }) => id);
    for (const operation of sequence) {
      await carryOut({ platform, players, post }, operation);
      expect(await findBreaches(platform.database, ids)).toEqual([]);
      for (const { id, expected } of players) {
        const { beads, stitches } = expected;
        expect(await platform.balances(id)).toEqual({ beads, stitches });
      }
    }
  });
}

// `test:platform-quality/fr-004` and `fr-004-defect` belong here, as soon as every owner of the requirement has its operations and its
// invariant. The wallet is the first of them.
describe("The properties of value", () => {
  it("hold for all generated sequences", { timeout: 1_800_000 }, async () => {
    const checking = checkEconomy("properties of value", (entry) => platform.post(entry));
    await expect(checking).resolves.toBeUndefined();
  });

  it("find a rule that pays twice when a result is repeated, with a short sequence", async () => {
    // The defect: every try gets a key of its own.
    const failing = checkEconomy("double payment", (entry) =>
      platform.post({ ...entry, key: randomUUID() }),
    );
    const error: unknown = await failing.then(
      () => undefined,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(Error);
    const { message } = Object(error);
    expect(message).toMatch(/PROPERTY_SEED=-?\d+/);
    const [, value = "[]"] = /^Value: (.*)$/m.exec(message) ?? [];
    expect(value.match(/"name"/g)?.length).toBeLessThanOrEqual(2);
    expect(value).toContain("repeat the last one");
  });
});
