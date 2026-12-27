/**
 * What the heads of pages say. The heads of all routes are part of the first script of every page, so they must not bring
 * all other texts of an area with them.
 */
export const headTexts = {
  en: {
    account: "Your account",
    register: "Create an account",
    signIn: "Sign in",
    reset: "Choose a new password",
    confirmEmail: "Confirm your address",
    sessions: "Your past games",
    session: "A past game",
    /** While nobody knows the player. */
    player: "Player",
    season: "Season",
    loyalty: "Loyalty",
    seasonDescription: (lastDay: string) =>
      `This season of Knit Arcade runs until the end of ${lastDay} in UTC. Then level, XP and ranking start again for everybody, and the rest stays.`,
    lobbyDescription:
      "A cozy arcade of small games, knitted by hand. Play demos right away, or collect beads with an account.",
    gamesDescription: "All games of Knit Arcade. Each one has a demo that you can play right away.",
    tournamentsDescription:
      "Tournaments of Knit Arcade: which ones are running, what an entry costs, and what the first three places win.",
    tournament: "Tournament",
    tournamentDescription: (games: string, entry: string, starts: string, ends: string) =>
      `A tournament with ${games}. The entry costs ${entry}. From ${starts} to ${ends} UTC.`,
    rankingsDescription:
      "The first 100 players of the running season of Knit Arcade. Their places follow from XP, and every season starts again for everybody.",
    about: "About the arcade",
    preview: "Preview",
    testParts: "Every shared part",
  },
};
