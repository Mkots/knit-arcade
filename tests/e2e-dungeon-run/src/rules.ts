import dungeonRun from "@knit-arcade/dungeon-run-server";
import {
  type Command,
  commandSchema,
  type Position,
  type View,
} from "@knit-arcade/dungeon-run-server/messages";
import { play } from "@knit-arcade/dungeon-run-server/reference-players";
import { seedRandom } from "@knit-arcade/game-module";

import type { Host } from "./game-page.ts";

const SEED = "0123456789abcdef0123456789abcdef";
const NO_TIME = { elapsedMs: 0 };

/** The real rules with a fixed seed, as the Game Server would run them. */
export function createRules(): {
  readonly onReady: (host: Host) => Promise<void>;
  readonly onCommand: (command: unknown, host: Host) => Promise<void>;
} {
  let run = dungeonRun.create({ seed: SEED });
  return {
    onReady: (host) => host.start(dungeonRun.view(run)),
    onCommand: async (command, host) => {
      const answer = dungeonRun.onCommand(run, commandSchema.parse(command), NO_TIME);
      if ("rejected" in answer) {
        const lastSeq = host.commands().length;
        return host.emit("play.command_handled", { lastSeq, refused: answer.rejected });
      }
      run = answer.state;
      await host.show(dungeonRun.view(run));
      const { kind } = dungeonRun.status(run);
      if (kind !== "running") await host.end(kind, dungeonRun.result(run).score);
    },
  };
}

/** Somebody who only knows the walls that were beside the hero, like a person who listens to the words. */
export function createListener(): (view: View) => Command {
  let floor = 0;
  let known: Position[] = [];
  return (view) => {
    if (view.floor !== floor) known = [];
    ({ floor } = view);
    const isNew = ({ x, y }: Position): boolean =>
      Math.abs(x - view.hero.x) + Math.abs(y - view.hero.y) === 1 &&
      !known.some((wall) => wall.x === x && wall.y === y);
    known.push(...view.walls.filter(isNew));
    return play("careful", { ...view, walls: known }, seedRandom(SEED)).command;
  };
}

/** A whole run of the listener, and its result. */
export function planRun(): { readonly commands: readonly Command[]; readonly score: number } {
  const decide = createListener();
  const commands: Command[] = [];
  let run = dungeonRun.create({ seed: SEED });
  while (dungeonRun.status(run).kind === "running") {
    const command = decide(dungeonRun.view(run));
    const answer = dungeonRun.onCommand(run, command, NO_TIME);
    if ("rejected" in answer) throw new Error("The listener ran against a wall");
    commands.push(command);
    run = answer.state;
  }
  if (dungeonRun.status(run).kind !== "completed") throw new Error("The run is not completed");
  return { commands, score: dungeonRun.result(run).score };
}
