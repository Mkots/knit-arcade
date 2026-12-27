import type { Direction, MonsterKind } from "@knit-arcade/dungeon-run-server/messages";

import type { DeclineReason, Problem } from "../client-state.ts";
import type { HeroColour } from "../journal.ts";

const KINDS: Readonly<Record<MonsterKind, string>> = { moth: "moth", beetle: "button beetle" };
const SIDES: Readonly<Record<Direction, string>> = {
  up: "up",
  right: "right",
  down: "down",
  left: "left",
};

const count = (value: number, one: string, many: string): string =>
  `${value} ${value === 1 ? one : many}`;

const DECLINED: Readonly<Record<DeclineReason, string>> = {
  insufficient_balance: "You have too few beads.",
  cancelled: "You decided against it.",
  not_available: "This is not possible at the moment.",
  sign_in_required: "You have to sign in on the platform for that.",
  expired: "The time was over.",
  purchase_in_progress: "It did not work. You can try it again.",
  unavailable: "It did not work. You can try it again.",
};

const PROBLEMS: Readonly<Record<Problem, string>> = {
  closed: "The platform closed the game.",
  outdated: "This version of the game is too old. Please load the page again.",
  no_answer: "The platform does not answer.",
  not_connected: "The game only runs inside of the platform. Please open it there.",
};

const COLOURS: Readonly<Record<HeroColour, string>> = {
  berry: "Berry",
  moss: "Moss",
  honey: "Honey",
  sky: "Sky",
};

/** Every text of the game. All of them were written for it. */
export const en = {
  title: "Dungeon Run",
  start: {
    intro:
      "Climb down five floors with your knitted hero. Dodge the moths, fight the button beetles, and open a chest if you dare.",
    run: "Start the run",
    howTo: "How to play",
    colour: "Wool of your hero",
    colours: COLOURS,
  },
  journal: {
    title: "Journal",
    empty: "No run finished yet.",
    runs: (runs: number, floor: number): string =>
      `${count(runs, "run", "runs")} finished. Deepest floor: ${floor}.`,
    notSaved: "The journal was not saved. You can still play.",
  },
  progress: {
    quests: "Quests",
    achievements: "Achievements",
    done: "Done",
    amount: (progress: number, target: number): string => `${progress} of ${target}`,
    tiers: { none: "", bronze: "Bronze", silver: "Silver", gold: "Gold" },
  },
  status: {
    label: "State of the run",
    floor: "Floor",
    health: "Health",
    score: "Score",
    turns: "Turns left",
    time: "Time left",
    of: (value: number, all: number): string => `${value} of ${all}`,
    fewTurns: "Only 30 turns left.",
    littleTime: "Only 60 seconds left.",
  },
  screen: (floor: number): string => `Floor ${floor} of 5`,
  loading: "The dungeon is loading…",
  controls: {
    label: "What the hero does",
    up: "Up",
    right: "Right",
    down: "Down",
    left: "Left",
    wait: "Wait",
    leave: "Leave the run",
  },
  refused: {
    blocked: "There is a wall. Choose another way.",
    far: "Choose a cell next to the hero.",
    other: "That did not work.",
  },
  turn: {
    arrived: (floor: number): string => `You are on floor ${floor}.`,
    stepped: (direction: Direction): string => `You step ${SIDES[direction]}.`,
    waited: "You wait.",
    attacked: (kind: MonsterKind, isGone: boolean): string =>
      isGone ? `You hit the ${KINDS[kind]}, and it is gone.` : `You hit the ${KINDS[kind]}.`,
    chestOpened: "You open the chest: 40 points.",
    floorCleared: "You take the stairs.",
    hurt: (kind: MonsterKind): string => `A ${KINDS[kind]} hits you.`,
    continued: "You go on. The monsters next to you are gone.",
    completed: "You climbed down the whole dungeon!",
    health: (health: number): string => `${health} health left.`,
    lastTurn: "That was the last turn.",
  },
  floor: {
    title: "The floor in words",
    hero: (row: number, column: number): string => `Your hero: row ${row}, column ${column} of 7`,
    beside: (direction: Direction, what: string): string => `${COMPASS[direction]}: ${what}`,
    free: "free",
    wall: "wall",
    border: "the end of the floor",
    stairs: "Staircase",
    chest: "Chest",
    openChest: "open chest",
    monster: (kind: MonsterKind, health: number, actsNext: boolean): string =>
      `${kind === "moth" ? "Moth" : "Button beetle"}, ${health} health, ${actsNext ? "acts next turn" : "rests next turn"}`,
    place: (what: string, way: string): string => `${what}: ${way}`,
    way: (steps: number, direction: Direction): string => `${steps} ${SIDES[direction]}`,
    here: "where you stand",
  },
  noPicture: "Your browser cannot draw the picture. You can play with the words and the buttons.",
  paused: {
    title: "The connection is lost",
    text: (seconds: number): string => `The run waits for ${count(seconds, "second", "seconds")}.`,
  },
  offer: {
    title: "Your hero has no health left",
    text: "Go on with 5 health on the same cell. The monsters next to you disappear.",
    timeLeft: (seconds: number): string => `${count(seconds, "second", "seconds")} left to decide.`,
    accept: "Go on",
    decline: "End the run",
    asking: "The platform asks you…",
  },
  declined: DECLINED,
  leaving: {
    title: "Leave the run?",
    text: "It ends now with the points so far.",
    leave: "Leave",
    stay: "Keep playing",
  },
  end: {
    completed: "You made it!",
    defeated: "The dungeon wins this time",
    abandoned: "You left the run",
    failed: "The game stopped because of a technical problem",
    failedText: "This run has no score. The platform tells you what happens to your stake.",
    outOfTurns: "All 300 turns are used up.",
    outOfTime: "The 10 minutes are over.",
    floors: "Cleared floors",
    chests: "Opened chests",
    health: "Health left",
    healthOnlyCompleted: "Only counts at the end of floor 5",
    sum: (amount: number, points: number): string => `${amount} × ${points}`,
    total: "Score",
    demo: "This was a demo. The result does not count.",
    again: "Another attempt",
    toStart: "Back to the start",
  },
  problems: PROBLEMS,
  tryAgain: "Try again",
  tutorial: {
    title: "How to play",
    step: (step: number, all: number): string => `${step} of ${all}`,
    steps: [
      {
        title: "Move",
        text: "Each step is a turn, and then the monsters act. Use the arrow keys, W A S D, the buttons, or tap a cell next to your hero. Space or a tap on the hero waits.",
      },
      {
        title: "Attack",
        text: "Move towards a monster to hit it. A moth takes 1 hit and acts every turn. A button beetle takes 2 hits, hurts more, and acts every second turn. The sign ! says who acts next, and z who rests.",
      },
      {
        title: "Chest",
        text: "Each floor has one chest worth 40 points. Step on it to open it. It is up to you if that is worth the way.",
      },
      {
        title: "Stairs",
        text: "The stairs lead down at once, also with monsters behind you. A floor is worth 120 points, and at the end each health 20.",
      },
    ],
    next: "Next",
    done: "Got it",
    skip: "Skip",
  },
};

const COMPASS: Readonly<Record<Direction, string>> = {
  up: "Above",
  right: "Right",
  down: "Below",
  left: "Left",
};

export type Texts = typeof en;
