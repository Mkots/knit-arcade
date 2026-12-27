import { randomBytes, randomUUID } from "node:crypto";

import { createWallet } from "@knit-arcade/api/wallet";
import { createDatabase } from "@knit-arcade/database";
import { expect, it } from "vitest";

import { GAMES } from "./games.ts";
import { readBeads } from "./overload.ts";
import { type PlayedSession, playSession } from "./player.ts";
import { registerPlayers } from "./prepare.ts";
import { createAsk } from "./requests.ts";
import { countCodes, judgeFailures, type Sample } from "./samples.ts";
import { SMALL, startSmallEnvironment } from "./small-environment.ts";

const LEFT = 5;

/** Takes beads from the only player, as sessions would. */
async function leaveBeads(databaseUrl: string, beads: number, left: number): Promise<void> {
  await using database = createDatabase({ url: databaseUrl, onError: () => {} });
  const wallet = createWallet({ clock: () => new Date(), names: {} });
  await database.transaction().execute(async (tx) => {
    const { id: accountId } = await tx
      .selectFrom("platform.account")
      .select("id")
      .executeTakeFirstOrThrow();
    const id = randomUUID();
    await wallet.post(tx, {
      key: `session:${id}`,
      kind: "session_stake",
      reference: { type: "game_session", id, gameId: "meteor-rush" },
      postings: [
        { side: "player", accountId, currency: "beads", amount: left - beads },
        { side: "games", currency: "beads", amount: beads - left },
      ],
    });
  });
}

// [test:platform-quality/fr-008-refusal#1]
it("A player of the load test has 5 beads left and starts a session", async () => {
  await using environment = await startSmallEnvironment();
  const { web, gameServer } = SMALL;
  const ask = createAsk(web);
  const [cookie] = await registerPlayers(web, 1);
  const [game] = GAMES;
  if (cookie === undefined || game === undefined) throw new Error("The player is missing");
  await leaveBeads(environment.databaseUrl, await readBeads(ask, cookie), LEFT);
  expect(await readBeads(ask, cookie)).toBe(LEFT);

  const samples: Sample[] = [];
  const sessions: PlayedSession[] = [];
  const play = () =>
    playSession(
      { cookie, game, longestMs: 1000 },
      {
        web,
        gameServer,
        ask,
        createSeed: () => randomBytes(16).toString("hex"),
        signal: new AbortController().signal,
        recorder: {
          record: (sample) => void samples.push(sample),
          delay: () => {},
          session: (session) => void sessions.push(session),
        },
      },
    );
  expect(await play()).toEqual({ refused: "insufficient_balance" });
  expect(sessions).toEqual([]);
  // The refusal is counted by its reason, and it is no failure.
  expect(countCodes(samples, "refused")).toEqual({ insufficient_balance: 1 });
  expect(judgeFailures(samples)).toMatchObject({ value: 0, met: true });

  // The player took the refill, so the next start works.
  expect(await readBeads(ask, cookie)).toBeGreaterThan(LEFT);
  expect(await play()).toEqual({});
  expect(sessions[0]?.settledAt).toBeDefined();
}, 90_000);
