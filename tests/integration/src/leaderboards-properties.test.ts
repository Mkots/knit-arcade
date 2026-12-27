import { checkProperty, timeLimit } from "@knit-arcade/properties";
import { array, constantFrom, nat, oneof, record } from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import {
  expectedPlaces,
  placesOf,
  startRankings,
  type TestRankings,
} from "./leaderboards-setup.ts";

const SEQUENCES = 1000;
const PLAYERS = 6;

let platform: TestRankings;
beforeAll(async () => {
  platform = await startRankings();
});
afterAll(() => platform[Symbol.asyncDispose]());

const player = nat(PLAYERS - 1);
const stepArbitrary = oneof(
  // Few amounts and few instants, so that many players are equal.
  {
    weight: 6,
    arbitrary: record({
      kind: constantFrom("award" as const),
      player,
      xp: constantFrom(50, 100, 150),
      later: constantFrom(0, 0, 1),
    }),
  },
  { weight: 2, arbitrary: record({ kind: constantFrom("report" as const), player }) },
  { weight: 2, arbitrary: record({ kind: constantFrom("block" as const), player }) },
  { weight: 1, arbitrary: record({ kind: constantFrom("lift" as const), player }) },
  { weight: 1, arbitrary: record({ kind: constantFrom("lose" as const, "keep" as const) }) },
);
type Step = Parameters<Parameters<typeof stepArbitrary.map>[0]>[0];

const consumer = () => {
  const found = platform.leaderboards.consumers.find(({ name }) => name === "leaderboards.season");
  if (found === undefined) throw new Error("There is no consumer");
  return found;
};

/** Delivers a report as the outbox does, in its transaction and after it. Its own content is not read. */
async function report(accountId: string): Promise<void> {
  const event = {
    id: "0197a000-0000-7000-8000-000000000001",
    name: "xp.awarded",
    version: 1,
    occurredAt: platform.clock(),
    accountId,
    payload: {},
  };
  const afterCommit = await platform.run((tx) => consumer().handle(tx, event, accountId));
  await afterCommit?.();
}

interface Player {
  xp: number;
  reachedAt: number;
  isBlocked: boolean;
}

type PlayerStep = Extract<Step, { readonly player: number }>;

/** Changes a player in the lasting data, and in what the test expects. */
async function change(step: PlayerStep, id: string, state: Player): Promise<void> {
  switch (step.kind) {
    case "award":
      platform.clock.moveBy(step.later);
      state.xp += step.xp;
      state.reachedAt = platform.clock().getTime();
      await storeXp(id, state.xp);
      break;
    case "block":
      state.isBlocked = true;
      await platform.blockUntil(id, null);
      return;
    case "lift":
      state.isBlocked = false;
      await platform.database
        .deleteFrom("platform.account_block")
        .where("account_id", "=", id)
        .execute();
      return;
    case "report":
  }
  await report(id);
}

async function storeXp(accountId: string, xp: number): Promise<void> {
  const reached = { xp, xp_reached_at: platform.clock() };
  await platform.database
    .insertInto("platform.season_progress")
    .values({ account_id: accountId, season_id: "2027-01", ...reached })
    .onConflict((conflict) => conflict.columns(["account_id", "season_id"]).doUpdateSet(reached))
    .execute();
}

async function play(steps: readonly Step[], players: readonly string[]): Promise<void> {
  const known = new Map<string, Player>(
    players.map((id) => [id, { xp: 0, reachedAt: 0, isBlocked: false }]),
  );
  /* oxlint-disable no-await-in-loop -- one step after the other */
  for (const step of steps) {
    if (step.kind === "keep") await platform.leaderboards.keepOnce();
    else if (step.kind === "lose") await platform.lose();
    else if ("player" in step) {
      const id = players[step.player] ?? "";
      const state = known.get(id);
      if (state === undefined) throw new Error("Nobody has this number");
      await change(step, id, state);
    }
  }
  /* oxlint-enable no-await-in-loop */

  const expected = [...known]
    .filter(([, { xp, isBlocked }]) => xp > 0 && !isBlocked)
    .toSorted(
      ([oneId, one], [otherId, other]) =>
        other.xp - one.xp || one.reachedAt - other.reachedAt || (oneId < otherId ? -1 : 1),
    )
    .map(([id]) => id);
  await platform.leaderboards.keepOnce();
  expect(await platform.storedKeys("*:meta")).toHaveLength(1);
  const { entries } = await platform.readSeason();
  expect(placesOf(entries)).toEqual(expectedPlaces(expected));
  expect(entries.map(({ xp }) => xp)).toEqual(expected.map((id) => known.get(id)?.xp));
}

// [test:leaderboards/sc-002#1]
it(
  `${SEQUENCES} generated sequences end with the order of the sorted lasting data`,
  { timeout: timeLimit(900_000) },
  async () => {
    const options = {
      arbitrary: array(stepArbitrary, { minLength: 1, maxLength: 20, size: "max" }),
      cases: SEQUENCES,
      instant: platform.clock(),
    };
    await expect(
      checkProperty("the ranking follows the data", options, async (steps) => {
        const players = await platform.addPlayers(PLAYERS);
        await platform.database.deleteFrom("platform.season_progress").execute();
        // The ranking of the case before is gone.
        await platform.lose();
        await play(steps, players);
        await platform.database.deleteFrom("platform.account_block").execute();
      }),
    ).resolves.toBeUndefined();
  },
);
