import type { GameModule } from "@knit-arcade/game-module";

import { continueRun } from "./continue.ts";
import {
  METEOR_RUSH_VERSION,
  type MeteorCommand,
  meteorCommandSchema,
  type MeteorView,
  meteorViewSchema,
} from "./messages.ts";
import { advance, startRun, statusOf } from "./run.ts";
import { resultOf } from "./score.ts";
import { type Run, STEPS_PER_SECOND } from "./state.ts";
import { viewOf } from "./view.ts";

/** The rules of Meteor Rush. */
// [impl:meteor-rush/fr-010#1]
const meteorRush: GameModule<Run, MeteorCommand, MeteorView> = {
  contract: 1,
  gameId: "meteor-rush",
  version: METEOR_RUSH_VERSION,
  tickRate: STEPS_PER_SECOND,
  commandSchema: meteorCommandSchema,
  viewSchema: meteorViewSchema,

  create: ({ seed }) => startRun(seed),
  // A command only says where the player wants to go. The next step moves the ship.
  onCommand: (run, command) => {
    if (statusOf(run).kind !== "running") return { rejected: "not_running" };
    return { state: { ...run, target: command.kind === "target" ? command.x : null } };
  },
  tick: advance,
  status: statusOf,
  view: viewOf,
  result: resultOf,
  continue: continueRun,
};

export default meteorRush;
