export const loyaltyTexts = {
  en: {
    title: "Loyalty",
    introduction:
      "Stitches are the thank-you of the arcade for playing, whatever the result. Here you see how each of yours came about.",
    toLoyalty: "How you earn stitches",
  },
};

export const loyaltyOverviewTexts = {
  en: {
    title: "What counts now",
    balance: "Your stitches",
    multiplier: "Season multiplier",
    factor: (value: string) => `× ${value}`,
    basedOn: (season: string, level: string) =>
      `For ${season}, because you reached level ${level} in the season before.`,
    withoutResult: (season: string) =>
      `For ${season}. You had no XP in the season before, so it is the smallest one.`,
    notFinal: (season: string) =>
      `For ${season}, for now. The last season is still being counted. If your multiplier turns out higher, the difference is added later.`,
    booster: "Stitch booster",
    boosterActive: (value: string) => `× ${value} for what you spend, until`,
    boosterInactive: "Not active",
    activeDay: "Active day",
    activeDayGranted: "You already have the stitches for today.",
    activeDayOpen: "Finish a paid game today to get the stitches for an active day.",
  },
};

export const loyaltyForecastTexts = {
  en: {
    title: "Next season",
    forecast: (level: string, value: string) =>
      `With your present level ${level}, your season multiplier would be × ${value} in the next season.`,
    canRise: "This is how it stands now. It can still rise until the end of the season.",
    largest: "This is the largest multiplier there is.",
  },
};

export const loyaltyGrantTexts = {
  en: {
    title: "Your stitches one by one",
    session: "Paid game",
    active_day: "Active day",
    tournament_entry: "Tournament entry",
    base_session: (beads: string) => `Spent: ${beads}`,
    base_active_day: (base: string) => `For the day: ${base}`,
    base_tournament_entry: (beads: string) => `Entry: ${beads}`,
    multiplier: (value: string) => `season multiplier × ${value}`,
    booster: (value: string) => `booster × ${value}`,
    result: (stitches: string) => `result: ${stitches}`,
    provisional: "Provisional",
    provisionalReason:
      "The last season is still being counted. If your multiplier turns out higher, the difference is added here.",
    correction: (value: string, added: string, total: string) =>
      `Later, your season multiplier became × ${value}: ${added} more, ${total} in total.`,
    noCorrection: (value: string) =>
      `Later, your season multiplier was final with × ${value}, so nothing was added.`,
    toSession: "Look at the game",
    none: "You have no stitches from playing yet. Finish a paid game, and the first ones appear here.",
    toGames: "Go to the games",
  },
};

export const loyaltyRuleTexts = {
  en: {
    title: "How it works",
    spend:
      "You get 1 stitch for each bead that you spend on a paid game and its extra tries, times your season multiplier and your stitch booster.",
    activeDay:
      "You get 50 stitches for each day in UTC on which you start a paid game that is played to its end, times your season multiplier.",
    tournament:
      "You get 1 stitch for each bead of a tournament entry once the tournament is over, times your season multiplier.",
    rounding: "Fractions are left out once, at the end of each calculation.",
    nothing:
      "Demo games, games whose beads were returned, and cancelled tournaments earn no stitches.",
    noExpiry: "Stitches do not expire, and they have no money value.",
    uses: "Where you can use them:",
    shop: "The shop",
    exchange: "The exchange in your wallet",
    calendar: "Missed days of the calendar",
  },
};
