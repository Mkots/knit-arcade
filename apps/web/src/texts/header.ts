// The header is part of every page, so these texts are in the first script. Those of its areas are not.

/** The way to the account in the header. */
export const accountLinkTexts = {
  en: {
    register: "Create an account",
    signIn: "Sign in",
    greeting: (nickname: string) => `Hello, ${nickname}`,
    account: "Your account",
    menu: "Account",
    balancesPending: "Counting your beads…",
    balancesUnavailable: "Beads and stitches unavailable",
    boosters: "Active boosters",
    boostersUnavailable: "Boosters unavailable",
    xp: (time: string) => `XP booster: ${time} left`,
    loyalty: (time: string) => `Stitch booster: ${time} left`,
  },
};

/** Amounts of both currencies, wherever they appear. */
export const currencyTexts = {
  en: {
    beads: "beads",
    bead: "bead",
    stitches: "stitches",
    stitch: "stitch",
  },
};
