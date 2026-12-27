export const rankingsTexts = {
  en: {
    description:
      "The first 100 players of the running season of Knit Arcade. Their places follow from XP, and every season starts again for everybody.",
    choices: "Which ranking",
    seasons: "Which season",
    season: "Season",
    runningSeason: "Running season",
    pastSeason: "A past season",
    bestScores: "Best scores",
    bestScoresIn: (game: string) => `Best scores in ${game}`,
    seasonRule:
      "This ranking follows from XP, so what you spend and how long you play both matter.",
    gameRule:
      "Only your best score of the season counts here, and neither your stake nor the number of your attempts.",
    runsUntil: "The season runs until",
    provisional:
      "This season is over, and its last results are still being counted. The places are provisional and can still change.",
    final: "This season is over, and these places are final.",
  },
};

export const rankingTexts = {
  en: {
    firstPlaces: "The first places",
    yourPlace: "Your place",
    place: "Place",
    player: "Player",
    level: "Level",
    levelOf: (level: string) => `Level ${level}`,
    xp: "XP",
    score: "Best score",
    you: "You",
    formerPlayer: "Former player",
    noXp: "Nobody has a place yet. Whoever gets XP first takes the first one, and every game played for beads gives XP.",
    noScores:
      "Nobody has a score in this season yet. Whoever plays this game for beads first takes the first place.",
    nobody: "Nobody had a place in this season.",
    toGames: "Look at the games",
    toGame: "Go to the game",
    noOwnXp: "You have no place yet. Your first XP of this season gives you one.",
    noOwnScore:
      "You have no score in this season yet. Play this game for beads to get your first one.",
    hadNoPlace: "You had no place in this season.",
    ownScore: (place: string, score: string) =>
      `You have place ${place} with a best score of ${score}.`,
  },
};
