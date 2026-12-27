import { describeGameModule } from "@knit-arcade/game-module/testing";
import * as fc from "fast-check";

import meteorRush from "./index.ts";
import type { MeteorCommand } from "./messages.ts";
import { createReferencePlayer } from "./reference-players.ts";
import { SEED } from "./test-runs.ts";

const startPlayer = () => createReferencePlayer({ skill: "average", seed: SEED });
let player = startPlayer();
let step = 0;

describeGameModule(meteorRush, {
  // It is asked again in the same step after each command, and once more from the start for the next game.
  play: (view): MeteorCommand | undefined => {
    if (view.step === 0) player = startPlayer();
    else if (view.step === step) return undefined;
    step = view.step;
    return player.next(view)[0];
  },
  commands: fc.oneof(
    fc
      .double({ noNaN: true, noDefaultInfinity: true })
      .map((x): MeteorCommand => ({ kind: "target", x })),
    fc.constant<MeteorCommand>({ kind: "stop" }),
  ),
});
