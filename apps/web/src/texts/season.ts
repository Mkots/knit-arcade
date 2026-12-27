export const seasonTexts = {
  en: {
    title: "Season",
    running: "The running season",
    unavailable:
      "The arcade cannot say what the running season is right now. Please try again in a moment.",
    description: (lastDay: string) =>
      `This season of Knit Arcade runs until the end of ${lastDay} in UTC. Then level, XP and ranking start again for everybody, and the rest stays.`,
    ends: "Ends",
    boundary: "Every season ends at midnight UTC, at the same moment for everybody.",
    left: "Time left",
    restarts: "What starts again",
    restartsLevel: "Your level goes back to 1",
    restartsXp: "Your XP go back to 0",
    restartsPlace: "Your place in the season ranking is open again",
    stays: "What stays",
    staysCurrency: "Your beads and stitches",
    staysItems: "Your items, and everything you wear",
    staysAchievements: "Your permanent achievements, and all others that you have unlocked",
    staysGames: "Your saved games, statistics and history",
    staysBoosters: "Your boosters, until their own end",
    toSeason: "About the running season",
  },
};

export const pastSeasonsTexts = {
  en: {
    title: "Your past seasons",
    guest: "Sign in to see what you reached in past seasons.",
    signIn: "Sign in",
    none: "You have no past season yet. The first one appears here after its end.",
    counting: (season: string) =>
      `${season} is over, and its results are still being counted. They appear here soon.`,
    level: "Level",
    xp: "XP",
    place: "Place",
    noPlace: "No place",
    multiplier: "Stitches in the season after it",
    factor: (value: string) => `× ${value}`,
    ranking: "Ranking of this season",
    pages: "Pages of past seasons",
    newer: "Newer seasons",
    older: "Older seasons",
  },
};
