export const lobbyTexts = {
  en: {
    description:
      "A cozy arcade of small games, knitted by hand. Play demos right away, or collect beads with an account.",
    outdated:
      "The arcade cannot reach its workshop at the moment, so what you see here may be out of date.",
    announcements: "Announcements",
    announcementsFailed: "The arcade cannot show its announcements right now.",
    ownFailed: "The arcade cannot show what belongs to you right now.",
    retry: "Try again",
    welcome: "Welcome to the arcade",
    introduction: "Small games, knitted by hand. Pick one and start knitting.",
    toGames: "See the games",
    previous: "Previous announcement",
    next: "Next announcement",
    goTo: (position: string) => `Announcement ${position}`,
    position: (position: string, count: string) => `${position} of ${count}`,
    games: "All games",
    tournaments: "Tournaments",
    noTournaments: "No tournament is running or planned at the moment.",
    allTournaments: "All tournaments",
    entry: (beads: string) => `Entry: ${beads}`,
    freeEntry: "Free entry",
    starts: "Starts",
    ends: "Ends",
    promotions: "More from the arcade",
  },
};

/** The frame around the pages of the editors, and around their drafts. */
export const editorialTexts = {
  en: {
    about: "About the arcade",
    unavailable: "The arcade cannot show this page right now.",
    outdated:
      "The arcade cannot reach its workshop at the moment, so this page may be out of date.",
    preview: "Preview, not public",
    previewEnds: "This link works until",
    previewTitle: "Preview",
  },
};
