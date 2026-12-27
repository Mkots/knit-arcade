/** The complete catalog. Another language may leave texts out. */
export const en = {
  title: "Meteor Rush",
  loading: "Loading…",

  // The lines beside the field.
  lives: "Lives",
  time: "Time",
  score: "Score",
  seconds: (seconds: number) => `${seconds} s`,
  leave: "Leave",

  // The controls, before the first command.
  controls: "How to play",
  controlsKeys: "Hold ← → or A D",
  controlsKeysFirst: "Click the field, then hold ← → or A D",
  controlsPointer: "Or move the mouse, or drag a finger",
  controlsGoal: "Avoid meteors and collect stars.",
  controlsSight: "You need to see the field to play this game.",
  field: "Field. Hold the left or right arrow key to steer.",

  // Interruptions.
  paused: "Paused",
  pausedText: "The connection was lost. The run stands still and goes on when it is back.",
  pausedLeft: (seconds: number) => `Waiting for up to ${seconds} seconds`,
  failed: "The run was ended",
  failedText: "A technical problem stopped this run.",
  noPage: "Open this game in the arcade",
  noPageText: "Meteor Rush only runs on a page of the arcade.",
  outdated: "Load the game again",
  outdatedText: "This version of the game does not fit the arcade any more.",

  // The offer after a defeat.
  offer: "No lives left",
  offerScore: (score: number) => `Your score is ${score}.`,
  offerReachable: (score: number) => `If you go on, you can still reach ${score}.`,
  offerLeft: (seconds: number) => `${seconds} seconds to decide`,
  offerOver: "The time to decide is over",
  goOn: "Continue with 1 life",
  endRun: "End the run",

  // What became of a purchase.
  asking: "The arcade is asking you…",
  cancelled: "Nothing was bought.",
  expired: "The time was over. Nothing was bought.",
  insufficientBalance: "You have not enough beads. Nothing was bought.",
  notAvailable: "This is not available now. Nothing was bought.",
  signInRequired: "You have to sign in for this. Nothing was bought.",
  purchaseFailed: "It did not work. You can try it again.",

  // The end.
  completed: "You made it through!",
  defeated: "The meteors got you",
  abandoned: "You left the run",
  resultScore: (score: number, highest: number) => `${score} of ${highest} points`,
  resultPerformance: (performance: number) => `Performance ${performance} of 1000`,
  resultDetails: (seconds: number, stars: number, hits: number) =>
    `${seconds} seconds, ${stars} ${stars === 1 ? "star" : "stars"}, ${hits} ${hits === 1 ? "hit" : "hits"}`,
  demoDoesNotCount: "This was a demo. The result does not count.",
  playAnotherDemo: "Play another demo",
  playAgain: "Ask for another attempt",

  // The question before leaving.
  leaving: "Leave this run?",
  leavingText: (score: number) =>
    `The run goes on until you leave. It then ends with ${score} points.`,
  playOn: "Play on",
  leaveRun: "Leave the run",

  // Only for assistive technology.
  announceStart: "The run has started. You have 3 lives.",
  announceResumed: "The run goes on.",
  announceLives: (lives: number) =>
    lives === 1 ? "Hit. 1 life left." : `Hit. ${lives} lives left.`,
};

export type Texts = typeof en;
