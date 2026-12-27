export const achievementTexts = {
  en: {
    title: "Achievements",
    guest:
      "Achievements belong to an account. With one, every paid game counts for them, and each tier brings its reward by itself.",
    empty: "There are no achievements at the moment.",
    game: "Game",
    allGames: "All games",
    onlyGame: (game: string) => `Counts only games of ${game}.`,
    minimum: (performance: string) =>
      `Counts only games with a performance of at least ${performance}.`,
    bronze: "Bronze",
    silver: "Silver",
    gold: "Gold",
    unlocked: "unlocked",
    loyalty: "stitch booster for 24 hours",
    xp: (xp: string) => `${xp} XP`,
    wayTo: (tier: string) => `Way to ${tier}`,
    complete: "All three tiers are yours.",
    ended: "Ended",
    noTier: "It ended without a tier.",
    season: (season: string) => `Season ${season}`,
    seasonEnds: "The season ends:",
    starts: "Starts:",
    ends: "Ends:",
    countsFrom: "Counts since",
    news: (tier: string, achievement: string) => `${tier} in ${achievement}!`,
    toList: "Look at your achievements",
  },
};

/** What each metric counts, after the numbers. */
export const metricTexts = {
  en: {
    settled_sessions: "paid games",
    best_performance: "points of performance",
    distinct_games: "different games",
    active_days: "days",
    tournaments_entered: "tournaments",
    tournaments_won: "victories",
    level_reached: "levels",
  },
};

export const achievementProgressTexts = {
  en: {
    of: (value: string, threshold: string, unit: string) => `${value} of ${threshold} ${unit}`,
  },
};
