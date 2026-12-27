import type { Stake } from "@knit-arcade/contracts";

export const PROFILES = ["new", "casual", "regular", "heavy", "optimizer"] as const;
export type Profile = (typeof PROFILES)[number];

export const STAKES: readonly Stake[] = [10, 20, 50, 100];
export const GAMES = ["meteor-rush", "memory-grid", "dungeon-run"] as const;
/** The middle one of three prices. */
export const ENTRY_BEADS = 100;
export const PLAYERS_IN_GROUP = 1000;
/** Of 100 sessions, so many are in the favourite game. The others share the rest. */
export const FAVOURITE_PERCENT = 60;

/** The standard deviations of performances. */
export const BETWEEN_PLAYERS = 80;
export const BETWEEN_SESSIONS = 180;
/** Below it, a session counts as a defeat that offers a continue. */
export const DEFEAT_BELOW = 500;
/** The most that a continue adds to a performance. This and the line above are a rough picture of a continue. */
export const CONTINUE_GAIN = 334;

/** A regular player exchanges with fewer beads than this, and so many stitches at once. */
export const SHORT_OF_BEADS = 200;
export const REGULAR_EXCHANGE = 5000;

interface Habits {
  /** In percent of all players. */
  readonly share: number;
  /** In percent of all days. */
  readonly activeDays: number;
  /** The mean on an active day. */
  readonly sessions: number;
  /** One of them for each session, with equal chances. */
  readonly stakes: readonly Stake[];
  /** The mean performance after so many sessions of the player. */
  readonly performance: (sessionsBefore: number) => number;
  /** In percent of all defeats. */
  readonly continues: number | "only with a gain";
  readonly exchange: "never" | "when short" | "first";
  readonly buysItems: boolean;
  /** In percent of all weeks. */
  readonly tournaments: number;
}

const LEARNING_SESSIONS = 50;
/** From 350 to 480 in the first sessions. */
const learn = (before: number): number =>
  350 + (130 * Math.min(before, LEARNING_SESSIONS)) / LEARNING_SESSIONS;

/** Who plays, and how. They are assumptions of the specification and say nothing about real people. */
export const HABITS: Readonly<Record<Profile, Habits>> = {
  new: {
    share: 10,
    activeDays: 40,
    sessions: 5,
    stakes: [10],
    performance: learn,
    continues: 2,
    exchange: "never",
    buysItems: true,
    tournaments: 0,
  },
  casual: {
    share: 48,
    activeDays: 43,
    sessions: 4,
    stakes: [10, 20],
    performance: () => 450,
    continues: 2,
    exchange: "never",
    buysItems: true,
    tournaments: 0,
  },
  regular: {
    share: 30,
    activeDays: 86,
    sessions: 10,
    stakes: [20],
    performance: () => 500,
    continues: 5,
    exchange: "when short",
    buysItems: true,
    tournaments: 30,
  },
  heavy: {
    share: 10,
    activeDays: 97,
    sessions: 40,
    stakes: [50],
    performance: () => 575,
    continues: 10,
    exchange: "first",
    buysItems: true,
    tournaments: 60,
  },
  optimizer: {
    share: 2,
    activeDays: 100,
    sessions: 40,
    stakes: [100],
    performance: () => 750,
    continues: "only with a gain",
    exchange: "first",
    buysItems: false,
    tournaments: 100,
  },
};
