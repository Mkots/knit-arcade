/** Amounts of both currencies, wherever they appear. */
export const currencyTexts = {
  en: {
    beads: "beads",
    bead: "bead",
    stitches: "stitches",
    stitch: "stitch",
  },
};

export const walletTexts = {
  en: {
    balances: "Your balance",
    beads: "Beads",
    stitches: "Stitches",
    noMoney:
      "Beads and stitches have no money value. They cannot be bought, paid out or given away.",
    refill: (beads: string) => `Fill up to ${beads}`,
    refillAvailable: (beads: string) =>
      `You have fewer than ${beads}, so the arcade fills them up for free, once a day.`,
    refillSufficient: (beads: string) =>
      `A free refill is possible once a day, as soon as you have fewer than ${beads}.`,
    refillUsed: "You had the free refill of today. The next one is possible from",
    refillInSession: "A free refill is possible as soon as your paid game is over.",
    refilled: (added: string, beads: string) => `You got ${added}. Now you have ${beads}.`,
    refillFailed: "The refill did not work:",
    refillRefused: "The refill is not possible any more. Look below for the reason.",
    refillUnknown: "Something got tangled here. Please try again.",
    history: "History",
    filter: "Which entries of the history",
    all: "Everything",
    emptyHistory: "There is nothing here yet.",
    more: "Show more",
    moreFailed: "More entries cannot be shown at the moment.",
    received: (amount: string) => `${amount} received`,
    given: (amount: string) => `${amount} spent`,
    balanceAfter: (balance: string) => `Then you had ${balance}`,
  },
};

/** What a transaction was, by its stable code. */
export const kindTexts = {
  en: {
    starting_grant: "Starting balance",
    email_bonus: "Bonus for your confirmed address",
    daily_refill: "Free refill",
    level_reward: "Reward for a new level",
    session_stake: "Stake for a game",
    session_continue: "Another try in a game",
    session_payout: "Payout of a game",
    session_refund: "Stake returned",
    continue_refund: "Unused try returned",
    tournament_entry: "Entry to a tournament",
    tournament_prize: "Prize of a tournament",
    tournament_refund: "Entry to a tournament returned",
    loyalty_session: "Stitches for a game",
    loyalty_activity: "Stitches for an active day",
    loyalty_tournament: "Stitches for a tournament",
    loyalty_season_topup: "Extra stitches of the season",
    reward_bundle: "Reward",
    item_compensation: "Stitches for something you had already",
    shop_purchase: "Purchase in the shop",
    calendar_buyback: "Missed day bought back",
    exchange: "Stitches exchanged for beads",
    admin_adjustment: "Correction by the arcade",
    account_closure: "Account closed",
  },
};

/** For a code that this page does not know yet. */
export const otherKindTexts = { en: { other: "Other change" } };
