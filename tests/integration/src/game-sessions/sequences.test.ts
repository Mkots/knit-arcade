import { randomUUID } from "node:crypto";

import { checkProperty, timeLimit } from "@knit-arcade/properties";
import {
  array,
  boolean,
  constantFrom,
  integer,
  nat,
  oneof,
  record,
  type Arbitrary,
} from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "../loyalty-fixture.ts";
import { findBreaches } from "../properties/invariants.ts";
import { SECOND } from "./fixture.ts";
import { readGrants } from "./stand-ins.ts";

const SEQUENCES = 1000;
const AT_ONCE = 8;

// With the real loyalty, because the rules compare its grants with the ledger.
let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
  await platform.passTime(120 * SECOND);
});
afterAll(() => platform[Symbol.asyncDispose]());

/** One request. The small numbers let requests repeat earlier ones, or contradict them. */
const request = oneof(
  {
    weight: 3,
    arbitrary: record({
      kind: constantFrom("start"),
      stake: constantFrom(10, 50, 100),
      key: nat(2),
    }),
  },
  { weight: 3, arbitrary: record({ kind: constantFrom("confirm"), server: nat(1) }) },
  { weight: 3, arbitrary: record({ kind: constantFrom("offer"), number: constantFrom(1, 2) }) },
  {
    weight: 3,
    arbitrary: record({ kind: constantFrom("buy"), number: constantFrom(1, 2), key: nat(2) }),
  },
  { weight: 1, arbitrary: record({ kind: constantFrom("play on"), applied: nat(2) }) },
  {
    weight: 3,
    arbitrary: record({
      kind: constantFrom("result"),
      server: nat(1),
      id: nat(1),
      applied: nat(2),
      performance: integer({ min: 0, max: 1001 }),
    }),
  },
  { weight: 1, arbitrary: record({ kind: constantFrom("failure"), server: nat(1) }) },
  { weight: 1, arbitrary: record({ kind: constantFrom("cancel"), key: nat(1) }) },
  {
    weight: 1,
    arbitrary: record({ kind: constantFrom("wait"), seconds: integer({ min: 1, max: 40 }) }),
  },
);

/** Requests that are sent together with the one before, or after its answer. */
const step = record({ request, isTogether: boolean(), isRepeated: boolean() });

type Generated<Value> = Value extends Arbitrary<infer Of> ? Of : never;
type Request = Generated<typeof request>;

/** What the player asks for, and the time that passes. The Game Server reports the rest. */
type PlayerKind = "start" | "buy" | "cancel" | "wait";

/** Plays one sequence with a new player, and returns the player with everything that was charged. */
function createPlay(player: string) {
  const keys = Array.from({ length: 3 }, () => randomUUID());
  const servers = [randomUUID(), randomUUID()];
  const known: string[] = [];
  let sequence = 0;

  /** The newest session. Late reports about it still come after its end. */
  const newest = (): string => known.at(-1) ?? randomUUID();

  const start = async (stake: number, key: string | undefined): Promise<void> => {
    await platform.ask(player, { stake }, key);
    const rows = await platform.database
      .selectFrom("platform.game_session")
      .select("id")
      .where("account_id", "=", player)
      .orderBy("charged_at")
      .orderBy("id")
      .execute();
    known.splice(0, known.length, ...rows.map((row) => row.id));
  };

  const lease = (phase: object): Promise<unknown> => {
    sequence += 1;
    return platform.report(newest(), "lease", { instanceId: servers[0], sequence, ...phase });
  };

  const report = (asked: Exclude<Request, { kind: PlayerKind }>): Promise<unknown> => {
    const instanceId = servers["server" in asked ? asked.server : 0];
    switch (asked.kind) {
      case "confirm":
        return platform.report(newest(), "start", { instanceId, moduleVersion: "1.0.0" });
      case "offer": {
        const { number } = asked;
        return lease({
          phase: "awaiting_continue",
          offer: { number },
          continuesApplied: number - 1,
        });
      }
      case "play on":
        return lease({ phase: "running", continuesApplied: asked.applied });
      case "result":
        return platform.report(newest(), "result", {
          instanceId,
          resultId: keys[asked.id],
          outcome: "defeated",
          score: 1,
          performance: asked.performance,
          continuesApplied: asked.applied,
          durationMs: 1,
          metrics: {},
        });
      case "failure":
        return platform.report(newest(), "failure", { instanceId, reason: "module_crash" });
    }
  };

  return async (asked: Request): Promise<unknown> => {
    switch (asked.kind) {
      case "start":
        return start(asked.stake, keys[asked.key]);
      case "buy":
        return platform.buyContinue(player, newest(), asked.number, keys[asked.key]);
      case "cancel":
        return platform.cancel(player, newest(), keys[asked.key]);
      case "wait":
        platform.clock.moveBy(asked.seconds * SECOND);
        return platform.sweep();
      case "confirm":
      case "offer":
      case "play on":
      case "result":
      case "failure":
        return report(asked);
    }
  };
}

/** Compares the balance with what the sessions say about their price and their value. */
async function expectExplained(player: string): Promise<number> {
  const sessions = await platform.database
    .selectFrom("platform.game_session")
    .selectAll()
    .where("account_id", "=", player)
    .execute();
  let beads = 1000;
  for (const { id, state, spend, payout } of sessions) {
    expect(["settled", "refunded"]).toContain(state);
    if (state === "settled") beads += (payout ?? 0) - (spend ?? 0);
    // Exactly one end, with its event.
    expect((await platform.readEvents(id)).map(({ name }) => name)).toEqual([
      `game_session.${state}`,
    ]);
    expect(Object.keys(await readGrants(platform.database, id)).length > 0).toBe(
      state === "settled",
    );
  }
  expect((await platform.balances(player)).beads).toBe(beads);
  expect(await findBreaches(platform.database, [player])).toEqual([]);
  return sessions.length;
}

// [test:game-sessions/sc-002#1]
it(
  `${SEQUENCES} generated sequences leave no value unexplained`,
  { timeout: timeLimit(1_800_000) },
  async () => {
    const counts = { sequences: 0, sessions: 0 };
    // Several players in each case, so that their requests meet as well.
    const arbitrary = array(array(step, { minLength: 4, maxLength: 24 }), {
      minLength: AT_ONCE,
      maxLength: AT_ONCE,
    });
    await checkProperty(
      "sessions without unexplained value",
      { arbitrary, cases: SEQUENCES / AT_ONCE, sequences: AT_ONCE },
      async (sequences) => {
        const players = await Promise.all(sequences.map(() => platform.createPlayer()));
        await Promise.all(
          sequences.map(async (steps, index) => {
            const send = createPlay(players[index] ?? "");
            let running: Promise<unknown>[] = [];
            for (const { request: asked, isTogether, isRepeated } of steps) {
              if (!isTogether) {
                await Promise.all(running);
                running = [];
              }
              running.push(send(asked));
              if (isRepeated) running.push(send(asked));
            }
            await Promise.all(running);
          }),
        );
        // Whatever is still open runs out of its time.
        await platform.passTime(180 * SECOND);
        for (const player of players) counts.sessions += await expectExplained(player);
        counts.sequences += sequences.length;
      },
    );
    // The sequences are about something.
    expect(counts.sequences).toBeGreaterThanOrEqual(SEQUENCES);
    expect(counts.sessions).toBeGreaterThan(SEQUENCES / 2);
  },
);
