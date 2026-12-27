export const catalogTexts = {
  en: {
    description: "All games of Knit Arcade. Each one has a demo that you can play right away.",
    filter: "Categories",
    all: "All games",
    empty: "There are no games yet. Purl is still knitting the first one.",
    unavailable: "The arcade cannot show its games right now.",
    retry: "Try again",
    outdated:
      "The arcade cannot reach its workshop at the moment. You can play demos, and playing with beads has to wait.",
  },
};

export const gamePageTexts = {
  en: {
    category: "Category",
    controls: "How to play",
    pictures: "Pictures of the game",
    inputs: "You can play with",
    keyboard: "Keyboard",
    mouse: "Mouse",
    touch: "Touch",
    withdrawn: "This game is not available at the moment.",
    others: "Look at the other games",
    unavailable: "The arcade cannot show this game right now.",
  },
};

/** The part of a page where a visitor chooses between a demo and a stake. */
export const launchTexts = {
  en: {
    title: "Play",
    /** On a page with several games. */
    titleOf: (game: string) => `Play ${game}`,
    demo: "Play the demo",
    demoOf: (game: string) => `Play the demo of ${game}`,
    demoLacks: "A demo has no rewards, no saved progress and no place in the rankings.",
    accountAdds: "With an account you play for beads, keep your progress and enter the rankings.",
    signIn: "Sign in",
    register: "Create an account",
    reading: "Counting your beads…",
    unreadable:
      "The arcade cannot read your beads and your open games right now, so you cannot choose a stake.",
    outdated: "Playing with beads is not possible at the moment. The demo is open.",
    retry: "Try again",
    balance: (beads: string) => `You have ${beads}.`,
    bead: "bead",
    beads: "beads",
    stake: "Choose your stake",
    tooExpensive: "more than you have",
    start: "Play with this stake",
    tooPoor: "Your beads do not cover a stake.",
    refill: "Go to the daily refill",
    openHere: "You have an open session in this game.",
    openElsewhere: (game: string) => `You have an open session in ${game}. Finish it first.`,
    resume: "Return to the session",
  },
};

/** The parts of the page of a game that other features fill. */
export const gameSectionTexts = {
  en: {
    ranking: "Best scores of this season",
    noScores: "Nobody has a score in this season yet.",
    formerPlayer: "Former player",
    you: "You",
    achievements: "Achievements",
    noAchievements: "This game has no achievements.",
    progress: (value: string, threshold: string) => `${value} of ${threshold}`,
    complete: "Complete",
    bronze: "Bronze",
    silver: "Silver",
    gold: "Gold",
    unlocked: "unlocked",
    tournaments: "Tournaments with this game",
    ends: "Ends",
  },
};
