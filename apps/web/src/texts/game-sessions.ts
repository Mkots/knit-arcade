/** What a game was worth, on the play page and in the history. */
export const worthTexts = {
  en: {
    completed: "You finished the game.",
    defeated: "The game was stronger this time.",
    abandoned: "You left the game before its end.",
    failed: "The game stopped because of a fault.",
    score: "Score",
    performance: "Performance",
    ofThousand: (value: string) => `${value} of 1,000`,
    spend: "Paid",
    payout: "Won",
    returned: "Given back",
    stitches: "Stitches",
    xp: "Experience",
    provisional: "The last season is still being counted, so more stitches can follow.",
    loyalty: "Look at your stitches",
    refund: (amount: string) => `Your ${amount} came back.`,
  },
};

/** The list of the paid games of a player, and one of them. */
export const sessionPageTexts = {
  en: {
    title: "Your past games",
    intro: "Games that you played for beads. Demos are not kept.",
    list: "Games that are over",
    empty: "You have not finished a game for beads yet.",
    games: "Choose a game",
    session: "A past game",
    details: "How it went",
    openOne: "This game is still open.",
    resume: "Go on playing",
    all: "All past games",
    again: "To the page of the game",
    began: "Begun",
    ended: "Ended",
    stake: "Stake",
    continues: "Further tries",
    noContinues: "None",
    continueOf: (number: string, price: string) => `Try ${number} for ${price}`,
    fact: (name: string, value: string) => `${name}: ${value}`,
    tournament: "This attempt counted for a tournament.",
  },
};

/** The state of a session, and the outcome of a settled one, in a word or two. */
export const sessionStateTexts = {
  en: {
    charged: "About to begin",
    active: "Open",
    awaiting_continue: "Waits for you",
    refunded: "Stake returned",
    completed: "Finished",
    defeated: "Defeated",
    abandoned: "Left early",
  },
};

export const continueStateTexts = {
  en: { bought: "bought", applied: "played", returned: "given back" },
};

/** Why a stake came back, by its stable code. */
export const refundTexts = {
  en: {
    not_started: "The game did not begin in time.",
    lease_expired: "The game table did not answer any more.",
    player_cancelled: "You cancelled the game before it began.",
    module_crash: "The game broke.",
    module_unresponsive: "The game stopped answering.",
    server_shutdown: "The game table had to close.",
  },
};
