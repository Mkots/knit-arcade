import { tournamentsParticipant } from "@knit-arcade/api/tournaments";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { METEOR, startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const exportOf = (player: string) =>
  platform.run((tx) => Promise.resolve(tournamentsParticipant.exportAccount?.(tx, player)));

// [test:tournaments/fr-021#1]
describe("A player deletes the account after a finalized tournament", () => {
  it("after an export with entries, attempts, places and prizes", async () => {
    const id = await platform.open();
    const [player = "", second = "", third = ""] = await platform.createEntrants(id, 3);
    const enteredAt = expect.any(String);
    const chargedAt = platform.clock().toISOString();
    const session = await platform.play(player, id, 900);
    await platform.play(second, id, 800);
    await platform.play(third, id, 700);
    await platform.moveToEnd(id);
    await platform.module.close();
    const cancelled = await platform.open();
    await platform.enter(player, cancelled);
    await platform.cancelTournament(cancelled);

    const tournament = { name: { en: "Winter Weekend" }, paidBeads: 100, enteredAt };
    const attempt = { gameSessionId: session, gameId: METEOR, chargedAt, performance: 900 };
    const exported = [
      {
        ...tournament,
        tournamentId: id,
        returned: false,
        attempts: [attempt],
        place: 1,
        score: 900,
        prizeBeads: 150,
      },
      {
        ...tournament,
        tournamentId: cancelled,
        returned: true,
        attempts: [],
        place: null,
        score: null,
        prizeBeads: null,
      },
    ];
    expect(await exportOf(player)).toEqual(exported);
    expect(await exportOf(await platform.createPlayer())).toEqual([]);

    await platform.deleteAccount(player);
    // The records stay, and nobody is behind them.
    expect(await exportOf(player)).toEqual(exported);
    const { standings } = await platform.readPage(id);
    expect(standings?.places).toMatchObject([
      { place: 1, player: null, score: 900, attempts: 1, prizeBeads: 150 },
      { place: 2, player: { nickname: platform.nicknameOf(second) } },
      { place: 3, player: { nickname: platform.nicknameOf(third) } },
    ]);
  });
});
