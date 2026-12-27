import { viewSchema as dungeonViewSchema } from "@knit-arcade/dungeon-run-server/messages";
import { play } from "@knit-arcade/dungeon-run-server/reference-players";
import { nextInt, seedRandom } from "@knit-arcade/game-module";
import { viewSchema as memoryViewSchema } from "@knit-arcade/memory-grid-server/messages";
import { createReferencePlayer as createMemoryPlayer } from "@knit-arcade/memory-grid-server/reference-players";
import { FIELD, meteorViewSchema } from "@knit-arcade/meteor-rush-server/messages";
import { createReferencePlayer as createMeteorPlayer } from "@knit-arcade/meteor-rush-server/reference-players";

/** Decides what a player does, from nothing but the views that a client gets. */
export interface Brain {
  /** Has to be called with every view. */
  readonly see: (view: unknown) => void;
  /** The next command, or nothing if there is nothing left to do. */
  readonly decide: () => object | undefined;
}

export interface GameLoad {
  readonly gameId: string;
  readonly players: number;
  readonly commandEveryMs: number;
  readonly meanLengthMs: number;
  readonly createBrain: (seed: string) => Brain;
}

/** The 100 players of a full run. */
export const GAMES: readonly GameLoad[] = [
  {
    gameId: "meteor-rush",
    players: 40,
    commandEveryMs: 100,
    meanLengthMs: 75_000,
    createBrain: steerShip,
  },
  {
    gameId: "memory-grid",
    players: 40,
    commandEveryMs: 2000,
    meanLengthMs: 100_000,
    createBrain: turnCards,
  },
  {
    gameId: "dungeon-run",
    players: 20,
    commandEveryMs: 1000,
    meanLengthMs: 240_000,
    createBrain: walkDungeon,
  },
];

// The shares below were chosen until the mean lengths were as the specification wants them. They say nothing about people.

/** Of 100 pilots, so many are strong. The others are average, and their runs are shorter. */
const STRONG_PILOTS = 25;
/** Of 100 taps while a card shows its motif, so many hit one that does. The rules refuse them. */
const IDLE_TAPS = 43;
/** Of 100 turns without a monster nearby, the hero waits in so many. */
const IDLE_TURNS = 80;
/** Steps to a monster that let the hero rest. */
const SAFE_DISTANCE = 3;

/** Numbers below a bound, always the same ones for a seed. */
function createDraw(seed: string): (bound: number) => number {
  let random = seedRandom(seed);
  return (bound) => {
    const drawn = nextInt(random, bound);
    random = drawn.random;
    return drawn.value;
  };
}

/** A finger on the screen sends its place all the time, and not only when it moves. */
function steerShip(seed: string): Brain {
  const skill = createDraw(seed)(100) < STRONG_PILOTS ? "strong" : "average";
  const player = createMeteorPlayer({ skill, seed });
  let command: object = { kind: "target", x: FIELD.width / 2 };
  return {
    see: (view) => {
      command = player.next(meteorViewSchema.parse(view)).at(-1) ?? command;
    },
    decide: () => command,
  };
}

function turnCards(seed: string): Brain {
  const player = createMemoryPlayer(seed, "regular");
  const draw = createDraw(seed);
  let latest: ReturnType<typeof memoryViewSchema.parse> | undefined;
  return {
    see: (view) => {
      latest = memoryViewSchema.parse(view);
    },
    decide: () => {
      if (latest?.cards.some(({ state }) => state === "closed") !== true) return undefined;
      const shown = latest.cards.findIndex(({ state }) => state !== "closed");
      return shown >= 0 && draw(100) < IDLE_TAPS
        ? { kind: "open", card: shown + 1 }
        : player(latest);
    },
  };
}

function walkDungeon(seed: string): Brain {
  const draw = createDraw(seed);
  let random = seedRandom(seed);
  let latest: ReturnType<typeof dungeonViewSchema.parse> | undefined;
  return {
    see: (view) => {
      latest = dungeonViewSchema.parse(view);
    },
    decide: () => {
      if (latest === undefined || latest.outcome !== null) return undefined;
      const { hero, monsters } = latest;
      const isSafe = monsters.every(
        ({ at }) => Math.abs(at.x - hero.x) + Math.abs(at.y - hero.y) >= SAFE_DISTANCE,
      );
      if (isSafe && draw(100) < IDLE_TURNS) return { kind: "wait" };
      const decision = play("careful", latest, random);
      random = decision.random;
      return decision.command;
    },
  };
}
