import { checkProperty, timeLimit } from "@knit-arcade/properties";
import { array, constantFrom, integer, nat, record, tuple } from "fast-check";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startProfiles, type TestProfiles } from "./player-profile-support.ts";

const SESSIONS = 1000;
const PLAYERS = 20;
const GAMES = ["meteor-rush", "memory-grid", "dungeon-run"] as const;

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
});
afterAll(() => platform[Symbol.asyncDispose]());

const session = record({
  player: nat(PLAYERS - 1),
  gameId: constantFrom(...GAMES),
  score: nat(100_000),
  performance: nat(1000),
  /** Where each of its one to three reports stands among all others. */
  reports: array(integer(), { minLength: 1, maxLength: 3 }),
});

interface Numbers {
  sessions: number;
  bestScore: number;
  bestPerformance: number;
}

/** Everything that the module counted, by the player and the game. */
async function readStatistics(players: readonly string[]): Promise<Map<string, Numbers>> {
  const rows = await platform.database
    .selectFrom("platform.player_game_statistics")
    .selectAll()
    .where("account_id", "in", players)
    .execute();
  return new Map(
    rows.map((row) => [
      `${row.account_id} ${row.game_id}`,
      {
        sessions: row.sessions,
        bestScore: row.best_score,
        bestPerformance: row.best_performance,
      },
    ]),
  );
}

// [test:player-profile/sc-003#1]
it(
  `counts ${SESSIONS} sessions exactly, in any order and with repetitions`,
  { timeout: timeLimit(600_000) },
  async () => {
    const sessions = array(session, { minLength: SESSIONS, maxLength: SESSIONS, size: "max" });
    await checkProperty(
      "statistics are a direct count",
      { arbitrary: tuple(sessions), cases: 1, sequences: PLAYERS },
      async ([generated]) => {
        const players: string[] = [];
        for (let count = 0; count < PLAYERS; count += 1)
          players.push(await platform.createPlayer());
        const expected = new Map<string, Numbers>();
        const stored = generated.map(({ player, reports, ...result }) => {
          const accountId = players[player] ?? "";
          const key = `${accountId} ${result.gameId}`;
          const known = expected.get(key) ?? { sessions: 0, bestScore: 0, bestPerformance: 0 };
          expected.set(key, {
            sessions: known.sessions + 1,
            bestScore: Math.max(known.bestScore, result.score),
            bestPerformance: Math.max(known.bestPerformance, result.performance),
          });
          return { accountId, reports, session: platform.describeResult(result) };
        });
        await platform.storeSessions(
          stored.map(({ accountId, session: each }) => Object.assign({ accountId }, each)),
        );
        const reports = stored
          .flatMap((each) => each.reports.map((position) => ({ ...each, position })))
          .toSorted((one, other) => one.position - other.position);
        for (const { accountId, session: each } of reports) {
          await platform.reportAgain(accountId, each);
        }
        await platform.untilDelivered();
        expect(await readStatistics(players)).toEqual(expected);
        await platform.rebuild();
        expect(await readStatistics(players)).toEqual(expected);
        // A rebuild is for all players, so those of earlier cases would make each case slower than the one before.
        await Promise.all(players.map((id) => platform.close(id)));
      },
    );
  },
);
