import type { GameSession } from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

import { decideLaunch, type LaunchChoice, readLaunchChoice } from "./launch-choice.ts";

const demo: LaunchChoice = { mode: "demo" };
const paid: LaunchChoice = {
  mode: "paid",
  stake: 50,
  operationKey: "0199d2b0-5555-7000-8000-000000000005",
};

describe("The choice in the history", () => {
  it("is read as the launch panel wrote it", () => {
    expect(readLaunchChoice({ launch: demo })).toEqual(demo);
    expect(readLaunchChoice({ launch: paid })).toEqual(paid);
    const tournamentId = "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10";
    expect(readLaunchChoice({ launch: { ...paid, tournamentId } })).toEqual({
      ...paid,
      tournamentId,
    });
  });

  it.each([
    ["nothing", undefined],
    ["another state", { key: "abc" }],
    ["a stake that is not offered", { launch: { ...paid, stake: 1000 } }],
    ["no key", { launch: { mode: "paid", stake: 50 } }],
    ["a demo with a stake", { launch: { mode: "demo", stake: 50 } }],
  ])("counts as missing if there is %s", (_, state) => {
    expect(readLaunchChoice(state)).toBeUndefined();
  });
});

describe("The play page", () => {
  const session: GameSession = {
    id: "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10",
    game: { id: "yarn", title: "Yarn" },
    state: "active",
    manifest: { id: "yarn" },
    stake: 10,
    tournamentId: null,
    chargedAt: "2026-12-27T12:00:00.000Z",
    startedAt: "2026-12-27T12:00:03.000Z",
    endedAt: null,
    continues: [],
    offer: null,
    result: null,
    effects: null,
    refund: null,
  };
  const open = { gameId: "yarn", source: "catalog", session } as const;

  it("goes on with an open session of this game, also with another stake in the choice", () => {
    expect(decideLaunch({ ...open, choice: undefined })).toEqual({ kind: "resume", session });
    expect(decideLaunch({ ...open, choice: paid })).toEqual({ kind: "resume", session });
  });

  it("starts what the visitor chose", () => {
    const other = { ...open, gameId: "knot" };
    expect(decideLaunch({ ...open, choice: demo })).toEqual({ kind: "demo" });
    expect(decideLaunch({ ...other, choice: paid })).toEqual({ kind: "paid", choice: paid });
    expect(decideLaunch({ ...open, session: undefined, choice: paid })).toEqual({
      kind: "paid",
      choice: paid,
    });
  });

  it("opens nothing of a withdrawn game but its open session", () => {
    const withdrawn = { ...open, source: "withdrawn" } as const;
    for (const choice of [demo, paid, undefined]) {
      expect(decideLaunch({ ...withdrawn, session: undefined, choice })).toEqual({
        kind: "withdrawn",
      });
    }
    expect(decideLaunch({ ...withdrawn, choice: demo })).toEqual({ kind: "withdrawn" });
    expect(decideLaunch({ ...withdrawn, choice: paid })).toEqual({ kind: "resume", session });
    expect(decideLaunch({ ...withdrawn, choice: undefined })).toEqual({ kind: "resume", session });
  });

  it("charges nothing without a choice", () => {
    const nothing = { gameId: "yarn", choice: undefined, session: undefined };
    expect(decideLaunch({ ...nothing, source: "file" })).toEqual({ kind: "demo" });
    expect(decideLaunch({ ...nothing, source: "catalog" })).toEqual({ kind: "game_page" });
  });
});
