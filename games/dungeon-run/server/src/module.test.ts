import { seedRandom } from "@knit-arcade/game-module";
import { describeGameModule } from "@knit-arcade/game-module/testing";
import * as fc from "fast-check";

import dungeonRun from "./index.ts";
import { play } from "./reference-players.ts";
import { move, SEED, WAIT } from "./stand-ins.ts";

describeGameModule(dungeonRun, {
  // The turn decides about its luck, because `play` keeps nothing between two turns.
  play: (view) =>
    play("average", view, seedRandom(SEED.slice(4) + String(view.turn).padStart(4, "0"))).command,
  commands: fc.constantFrom(WAIT, move("up"), move("right"), move("down"), move("left")),
});
