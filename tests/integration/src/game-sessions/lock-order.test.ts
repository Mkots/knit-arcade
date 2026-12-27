import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startSessions, type TestSessions } from "./fixture.ts";

// The order of docs/design/foundations.md: account, game session, wallet. Transactions that keep to it never wait for each other in a circle.

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

type Row = "account" | "session" | "wallet";
interface Played {
  readonly player: string;
  readonly id: string;
}

const lockRow = (row: Row, { player, id }: Played) =>
  ({
    account: sql`select from platform.account where id = ${player} for update nowait`,
    session: sql`select from platform.game_session where id = ${id} for update nowait`,
    wallet: sql`select from platform.wallet where account_id = ${player} for update nowait`,
  })[row];

/** Whether nobody holds the row right now. */
async function isFree(row: Row, played: Played): Promise<boolean> {
  try {
    await lockRow(row, played).execute(platform.database);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "55P03") return false;
    throw error;
  }
}

const untilSomebodyWaits = () =>
  expect
    .poll(async () => {
      const { rows } = await sql`
        select pid from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'
      `.execute(platform.database);
      return rows.length;
    })
    .toBeGreaterThan(0);

/** Every operation that changes the value of a session and needs its player. */
const operations: readonly [
  name: string,
  prepare: () => Promise<Played & { run: () => Promise<{ status: number }> }>,
][] = [
  [
    "a result",
    async () => {
      const { player, id, server } = await platform.startPlaying();
      return { player, id, run: () => server.result() };
    },
  ],
  [
    "a failure",
    async () => {
      const { player, id, server } = await platform.startPlaying();
      return { player, id, run: () => server.failure() };
    },
  ],
  [
    "a continue",
    async () => {
      const { player, id, server } = await platform.startPlaying();
      await server.askForOffer(1);
      return { player, id, run: () => platform.buyContinue(player, id, 1) };
    },
  ],
  [
    "a cancellation",
    async () => {
      const { player, id } = await platform.startCharged();
      return { player, id, run: () => platform.cancel(player, id) };
    },
  ],
];

describe.each(operations)("The transaction of %s", (_, prepare) => {
  it("locks the account, then the session, then the wallet", async () => {
    const { run, ...played } = await prepare();
    const release: Partial<Record<Row, () => Promise<void>>> = {};
    for (const row of ["account", "session", "wallet"] as const) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one lock after the other
      release[row] = await platform.hold(lockRow(row, played));
    }
    const running = run();

    // It waits for the account and has nothing else yet.
    await untilSomebodyWaits();
    await release.session?.();
    expect(await isFree("session", played)).toBe(true);
    const session = await platform.hold(lockRow("session", played));

    await release.account?.();
    await expect.poll(() => isFree("account", played)).toBe(false);
    await release.wallet?.();
    expect(await isFree("wallet", played)).toBe(true);
    const wallet = await platform.hold(lockRow("wallet", played));

    await session();
    await expect.poll(() => isFree("session", played)).toBe(false);
    expect(await isFree("account", played)).toBe(false);

    await wallet();
    expect((await running).status).toBeLessThan(300);
    expect(await isFree("account", played)).toBe(true);
  });
});
