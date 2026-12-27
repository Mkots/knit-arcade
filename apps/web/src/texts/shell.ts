export const shellTexts = {
  en: {
    brand: "Knit Arcade",
    title: (page: string) => `${page} – Knit Arcade`,
    description: "A cozy arcade of small games, knitted by hand.",
    sharePicture: "The name Knit Arcade between two rows of stitches",
    skip: "Skip to the content",
    navigation: "Main navigation",
    menu: "Menu",
    collapse: "Collapse the sidebar",
    closeNotice: "Close the notice",
    offline: "The connection is lost. What you see stays, and actions wait until it is back.",
    otherLanguage: (language: string) => `Read this page in ${language}`,
  },
};

/** What belongs to the operator of the arcade. */
export const siteTexts = {
  en: {
    notice: "Notice from the arcade",
    contact: "You can write to the arcade:",
  },
};

/** The names of the destinations, by their identifier. */
export const destinationTexts = {
  en: {
    lobby: "Lobby",
    games: "Games",
    tournaments: "Tournaments",
    rewards: "Rewards",
    profile: "Profile",
    rankings: "Rankings",
    shop: "Shop",
    wallet: "Wallet",
    settings: "Settings",
    // No entry of the navigation. The menu of the account leads there.
    progress: "Progress",
  },
};

export const pageTexts = {
  en: {
    statusPending: "Checking the workshop…",
    statusReady: "The workshop is open",
    statusUnavailable: "The workshop is closed right now",
    notOpenYet: "This part of the arcade is not open yet. Purl is still knitting it.",
    notFound: "A dropped stitch",
    notFoundReason: "There is nothing at this address.",
    unexpected: "A tangled thread",
    unexpectedReason: "Something went wrong. Please try again in a moment.",
    back: "Back to the start page",
  },
};
