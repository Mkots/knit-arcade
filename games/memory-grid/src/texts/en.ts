import type { ClientState } from "../client-state.ts";

type Waiting = Exclude<ClientState, { view: unknown }>["screen"];
type Outcome = Extract<ClientState, { screen: "ended" }>["outcome"];

const seconds = (count: number): string => (count === 1 ? "1 second" : `${count} seconds`);
const mismatches = (count: number): string => (count === 1 ? "1 mismatch" : `${count} mismatches`);

/** All texts of the game. Its type is the one of every language. */
export const en = {
  title: "Memory Grid",
  board: "Cards",
  motifs: {
    ballOfYarn: "Ball of yarn",
    button: "Button",
    needle: "Needle",
    thimble: "Thimble",
    scissors: "Scissors",
    mitten: "Mitten",
    hat: "Hat",
    sheep: "Sheep",
  },

  waiting: {
    connecting: "Connecting to the arcade…",
    loading: "The cards are being dealt…",
    not_embedded: "Memory Grid is played inside of Knit Arcade.",
    not_connected: "The game cannot reach the arcade. Load the page again to try once more.",
    outdated: "This version of the game is out of date. Load the page again to go on.",
    closed: "The game is closed.",
  } satisfies Record<Waiting, string>,
  toArcade: "Go to Knit Arcade",

  pairs: "Pairs",
  mismatchesLeft: "Mismatches left",
  time: "Time left",
  score: "Score",
  ofAll: (count: number, all: number) => `${count} of ${all}`,

  position: (row: number, column: number) => `Row ${row}, column ${column}`,
  faceDown: "face down",
  open: "open",
  found: "found",

  hintStart: "Open two cards. Equal ones are a pair.",
  hintOpened: "Now open its partner.",
  hintPair: "A pair! Open the next card.",
  hintMismatch: "No match. Open the next card.",

  dealt: (left: number, time: number) =>
    `16 cards lie face down. ${mismatches(left)} and ${seconds(time)} are left.`,
  goesOn: (pairs: number, left: number, time: number) =>
    `The game goes on. ${pairs} of 8 pairs found, ${mismatches(left)} and ${seconds(time)} left.`,
  pairFound: (pairs: number, left: number) =>
    `A pair. ${pairs} of 8 pairs found, ${mismatches(left)} left.`,
  noMatch: (left: number) => `No match. ${mismatches(left)} left.`,
  timeLeft: (time: number) => `${seconds(time)} left.`,

  paused: "The connection is interrupted",
  pausedDetail: "The time stands still. The game goes on by itself.",

  offerTitle: "Out of mismatches",
  offerScore: (score: number) => `Your score is ${score}.`,
  offerEffect: "A continue gives you 3 more mismatches. The cards and the time stay as they are.",
  offerLimit: (highest: number) => `You can still reach ${highest} at most.`,
  offerTime: (time: number) => `${seconds(time)} to decide`,
  offerAnnounced: (score: number, highest: number, time: number) =>
    `Out of mismatches. Your score is ${score}. A continue gives you 3 more mismatches, and you can still reach ${highest} at most. You have ${seconds(time)} to decide.`,
  continue: "Continue",
  endAttempt: "End the attempt",

  outcomes: {
    completed: "All pairs found",
    defeated: "Out of mismatches",
    abandoned: "The attempt was ended",
  } satisfies Record<Outcome, string>,
  timeIsUp: "Time is up",
  resultScore: (score: number) => `Score ${score}`,
  pairPoints: (pairs: number) => (pairs === 1 ? "1 pair" : `${pairs} pairs`),
  sparedPoints: (left: number) => `${mismatches(left)} left`,
  sparedNothing: "Mismatches left count when all pairs are found",
  anotherDemo: "Play another demo",
  extraAttempt: "Play an extra attempt",
  lostTitle: "The attempt is over",
  lostDemo: "The connection was lost, and a demo cannot go on after that.",
  lostPaid: "Something went wrong. The arcade tells you what follows.",
  notStarted: "This did not work. Try it again.",

  asking: "The arcade is asking you…",
  declined: {
    cancelled: "Nothing was bought.",
    expired: "The time to decide was over. Nothing was bought.",
    insufficient_balance: "You do not have enough beads.",
    not_available: "This is not available any more.",
    purchase_in_progress: "Another decision is still open.",
    sign_in_required: "You need an account for this.",
    unavailable: "This did not work. The arcade shows whether something was paid.",
  },

  progress: "Quests and achievements",
  progressLoading: "Loading…",
  progressGuest: "Progress needs an account. A demo does not count for quests and achievements.",
  progressEmpty: "There is nothing for this game today.",
  progressFailed: "The progress cannot be loaded.",
  tryAgain: "Try again",
  progressCount: (progress: number, target: number) => `${progress} of ${target}`,
  progressDone: "Done",
  tiers: { none: "No tier yet", bronze: "Bronze", silver: "Silver", gold: "Gold" },
};

export type Texts = typeof en;
