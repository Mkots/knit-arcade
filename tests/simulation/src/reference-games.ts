import dungeonRun from "@knit-arcade/dungeon-run-server";
import { play as playDungeon } from "@knit-arcade/dungeon-run-server/reference-players";
import { type GameModule, seedRandom } from "@knit-arcade/game-module";
import memoryGrid from "@knit-arcade/memory-grid-server";
import { createReferencePlayer as createMemoryPlayer } from "@knit-arcade/memory-grid-server/reference-players";
import meteorRush from "@knit-arcade/meteor-rush-server";
import { createReferencePlayer as createMeteorPlayer } from "@knit-arcade/meteor-rush-server/reference-players";

import { median } from "./measures.ts";

const LEVELS = 3;
/** Blocked moves do not end a game, so a mistake in a player could play for ever. */
const MAX_DECISIONS = 100_000;

/** Decides from what a player sees. */
type Decide<View, Command> = (view: View) => readonly Command[];

/** Plays one game directly with its rules, and returns the performance. */
function play<State, Command, View>(
  module: GameModule<State, Command, View>,
  seed: string,
  decide: Decide<View, Command>,
): number {
  let state = module.create({ seed });
  for (let step = 0; module.status(state).kind === "running"; step += 1) {
    if (step === MAX_DECISIONS) throw new Error(`A game of ${module.gameId} has no end`);
    const time = {
      elapsedMs: module.tickRate === undefined ? 0 : Math.round((step * 1000) / module.tickRate),
    };
    for (const command of decide(module.view(state))) {
      const answer = module.onCommand(state, command, time);
      if ("state" in answer) state = answer.state;
    }
    if (module.tick !== undefined) state = module.tick(state, time);
  }
  return module.result(state).performance;
}

const seedOf = (game: number, player: number): string =>
  game.toString(16).padStart(8, "0") + player.toString(16).padStart(24, "0");

/** A third of the sessions has a weak, an average and a strong player. */
const pickLevel = <const Level>(levels: readonly [Level, Level, Level], session: number): Level =>
  levels[session % LEVELS] ?? levels[0];

const PLAYS: Readonly<Record<string, (session: number) => number>> = {
  "meteor-rush": (session) => {
    const skill = pickLevel(["weak", "average", "strong"], session);
    const player = createMeteorPlayer({ skill, seed: seedOf(1, session) });
    return play(meteorRush, seedOf(2, session), (view) => player.next(view));
  },
  "memory-grid": (session) => {
    const level = pickLevel(["beginner", "regular", "expert"], session);
    const player = createMemoryPlayer(seedOf(3, session), level);
    return play(memoryGrid, seedOf(4, session), (view) => [player(view)]);
  },
  "dungeon-run": (session) => {
    const level = pickLevel(["beginner", "average", "careful"], session);
    let random = seedRandom(seedOf(5, session));
    return play(dungeonRun, seedOf(6, session), (view) => {
      const decision = playDungeon(level, view, random);
      random = decision.random;
      return [decision.command];
    });
  },
};

export interface ReferenceGame {
  readonly gameId: string;
  readonly performance: number;
}

/** The median performance of the reference players in each game. */
export function playReferenceGames(sessions: number): ReferenceGame[] {
  return Object.entries(PLAYS).map(([gameId, playOne]) => ({
    gameId,
    performance: median(Array.from({ length: sessions }, (_, session) => playOne(session))),
  }));
}
