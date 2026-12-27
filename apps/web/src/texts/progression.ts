export const progressTexts = {
  en: {
    season: "This season",
    introduction:
      "Everything you do in a season gives you XP. They lead to levels, and each level has a reward that you get at once.",
    guest:
      "Progress belongs to an account. With one, you gain XP in every paid game and reach levels.",
    signIn: "Sign in",
    register: "Create an account",
    level: (level: string) => `Level ${level}`,
    wayTo: (level: string) => `Way to level ${level}`,
    ofXp: (gained: string, needed: string, level: string) =>
      `${gained} of ${needed} XP to level ${level}`,
    missing: (xp: string) => `${xp} XP are missing.`,
    next: "The next reward:",
    top: "You have reached all levels of this season. Your XP still count for the ranking.",
    total: (xp: string, season: string) => `${xp} XP in ${season}`,
    ends: "The season ends, and with it your way through the levels:",
    levels: "All levels and their rewards",
    range: (first: string, last: string) => `Levels ${first} to ${last}`,
    received: "Received",
    ahead: "Not reached yet",
    from: (xp: string) => `From ${xp} XP`,
    booster: "XP booster for 24 hours",
    compensated: (item: string) => `Stitches for ${item}, which you owned already`,
    sources: "Where your XP come from",
    startHere: "You have no XP yet. This is what gives you some:",
    amount: (xp: string) => `${xp} XP`,
  },
};

/** Each kind of source, and what it gives. */
export const sourceTexts = {
  en: {
    session: "Paid games",
    active_day: "Active days",
    quest: "Daily quests",
    achievement_tier: "Achievements",
    tournament_participation: "Tournaments you took part in",
    tournament_place: "Places in tournaments",
  },
};

export const sourceHintTexts = {
  en: {
    session: "1 XP for each bead you spend on a game, and more with a booster",
    active_day: "50 XP for the first paid game of each day",
    quest: "50 XP for each quest",
    achievement_tier: "100 XP for bronze, 250 for silver and 500 for gold",
    tournament_participation: "100 XP for each tournament with a valid attempt",
    tournament_place: "1,000 XP for the first place, 600 for the second and 400 for the third",
  },
};

/** What a paid game brought, next to its other numbers. */
export const sessionProgressTexts = {
  en: {
    xp: (xp: string) => `You gained ${xp} XP.`,
    boosted: (xp: string) => `You gained ${xp} XP, with your booster.`,
    activeDay: (xp: string) => `${xp} XP more for your first paid game of the day.`,
    reached: (level: string) => `You reached level ${level}!`,
    toProgress: "Look at your progress",
  },
};
