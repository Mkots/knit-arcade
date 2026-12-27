import type { GameModule } from "@knit-arcade/game-module";

import { continueRun } from "./continue.ts";
import {
  type Command,
  commandSchema,
  DUNGEON_RUN_VERSION,
  type View,
  viewSchema,
} from "./messages.ts";
import { letTimePass, startRun } from "./run.ts";
import { describeResult } from "./score.ts";
import type { Run } from "./state.ts";
import { playTurn } from "./turn.ts";
import { describeView } from "./view.ts";

/** The rules of Dungeon Run. */
// [impl:dungeon-run/fr-012#1]
const dungeonRun: GameModule<Run, Command, View> = {
  contract: 1,
  gameId: "dungeon-run",
  version: DUNGEON_RUN_VERSION,
  tickRate: 1,
  commandSchema,
  viewSchema,

  create: ({ seed }) => startRun(seed),
  onCommand: (run, command) => {
    if (run.status !== "running") return { rejected: "not_running" };
    const state = playTurn(run, command);
    return state === undefined ? { rejected: "blocked" } : { state };
  },
  tick: (run, { elapsedMs }) => letTimePass(run, elapsedMs),
  status: ({ status, continueAllowed }) =>
    status === "defeated" ? { kind: status, continueAllowed } : { kind: status },
  view: describeView,
  result: describeResult,
  continue: continueRun,
};

export default dungeonRun;
