import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findBreaches } from "./properties/invariants.ts";
import { startWallet, type TestWallet } from "./wallet/fixture.ts";

const REQUESTS = 20;

type Answer = Awaited<ReturnType<TestWallet["request"]>>;

interface Operation {
  readonly name: string;
  /** A player who can carry out the operation once. */
  readonly prepare: (platform: TestWallet) => Promise<string>;
  readonly send: (platform: TestWallet, player: string, key: string) => Promise<Answer>;
  /** What the ledger has after one success, the oldest first. */
  readonly kinds: readonly string[];
  /** Why another request with a key of its own fails. */
  readonly refusal: string;
}

/**
 * The operations of a player that move value and have a key. Every later feature adds its line. `test:platform-quality/fr-005` belongs here
 * as soon as this list is compared with the routes that demand the header, and has the purchase (015).
 */
const OPERATIONS: readonly Operation[] = [
  {
    name: "a refill",
    prepare: (platform) => platform.createPlayerWith(0),
    send: (platform, player, key) => platform.request("POST", "/v1/wallet/refill", { player, key }),
    kinds: ["starting_grant", "session_stake", "daily_refill"],
    refusal: "refill_used_today",
  },
];

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readKinds = async (player: string) =>
  (await platform.readLedger(player)).map(({ kind }) => kind);

describe.each(OPERATIONS)("20 simultaneous requests for $name", (operation) => {
  const sendTogether = (player: string, chooseKey: () => string) =>
    Promise.all(
      Array.from({ length: REQUESTS }, () => operation.send(platform, player, chooseKey())),
    );

  it("with one key have one effect, and all get its answer", async () => {
    const player = await operation.prepare(platform);
    const key = randomUUID();
    const answers = await sendTogether(player, () => key);
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([200]));
    expect(new Set(answers.map(({ body }) => JSON.stringify(body))).size).toBe(1);
    const first = answers.filter(({ headers }) => !headers.has("idempotent-replay"));
    expect(first).toHaveLength(1);
    expect(await readKinds(player)).toEqual(operation.kinds);
    expect(await findBreaches(platform.database, [player])).toEqual([]);
  });

  it("with different keys end as if they had come one after the other", async () => {
    const player = await operation.prepare(platform);
    const answers = await sendTogether(player, randomUUID);
    const refused = answers.filter(({ status }) => status !== 200);
    expect(refused).toHaveLength(REQUESTS - 1);
    for (const { body } of refused) {
      expect(body).toMatchObject({ error: { code: operation.refusal } });
    }
    expect(await readKinds(player)).toEqual(operation.kinds);
    expect(await findBreaches(platform.database, [player])).toEqual([]);
  });
});
