export const rewardsTexts = {
  en: {
    introduction:
      "Every day of the month has a small reward. Claim it on its day, or buy it back later in the month with stitches.",
    guest:
      "The calendar belongs to an account. With one, you find stitches in it every day, and four times a month a booster.",
    progress: "Levels bring rewards as well. Look at your progress",
    signIn: "Sign in",
    register: "Create an account",
    noScript: "Claiming a reward needs JavaScript, which is switched off in this browser.",
  },
};

export const calendarTexts = {
  en: {
    title: (month: string) => `Calendar of ${month}`,
    theme: "The pocket calendar",
    description: "Purl has sewn a pocket for each day of the month. Have a look what is inside.",
    dayText: "A pocket from Purl",
    dayEnds: "Today ends:",
    monthEnds: "The month ends, and with it the time to buy back a day:",
    balance: (stitches: string) => `You have ${stitches}.`,
    xp: "XP booster for 24 hours",
    loyalty: "Stitch booster for 24 hours",
    claim: "Claim",
    claimDay: (day: string) => `Claim ${day}`,
    buyBack: "Buy back",
    buyBackDay: (day: string, price: string) => `Buy back ${day} for ${price}`,
    received: (stitches: string) => `You received ${stitches}.`,
    receivedWithBooster: (stitches: string, booster: string) =>
      `You received ${stitches} and a booster: ${booster}.`,
    failed: (day: string, reason: string) => `${day}: ${reason}`,
  },
};

/** The state of a day, by its stable code. */
export const dayStateTexts = {
  en: {
    claimed: "Claimed",
    bought_back: "Bought back",
    available: "Available today",
    upcoming: "Upcoming",
    before_registration: "Before you joined",
  },
};

export const missedTexts = { en: { missed: (price: string) => `Missed, costs ${price}` } };

export const buyBackTexts = {
  en: {
    title: (day: string) => `Buy back ${day}?`,
    price: "Price",
    reward: "Reward",
    now: "You have",
    missing: (stitches: string) =>
      `You need ${stitches} more. The reward itself cannot pay for its price.`,
    confirm: (price: string) => `Buy back for ${price}`,
    cancel: "Close",
    running: "The day is being bought back…",
  },
};

/** For each code that a claim or buying back can be refused with: why, and what the player can do. */
export const receiveRefusalTexts = {
  en: {
    invalid_request: "The arcade did not understand this. Please load the page again.",
    sign_in_required: "You are not signed in any more. Please sign in and try again.",
    account_blocked: "This account is blocked, so it cannot receive rewards.",
    already_received: "You received the reward of this day already.",
    insufficient_balance: "You do not have enough stitches for this day.",
    idempotency_conflict: "This was already used for another day. Please load the page again.",
    unavailable:
      "The arcade does not answer at the moment. Please try again. You never pay twice for a day.",
    unknown: "Something got tangled here. Please try again. You never pay twice for a day.",
  },
};

/** The same for a day that is over, or that cannot be bought back any more. */
export const dayOverTexts = {
  en: {
    claimed: "A new day has started, so this one is over. The calendar shows what you can do now.",
    bought_back: "This day cannot be bought back any more.",
  },
};

export const boosterTexts = {
  en: {
    title: "Your boosters",
    xp: "XP",
    loyalty: "Stitches",
    active: (factor: string) => `${factor} times as many until`,
    inactive: "Not boosted now",
    rule: "A booster counts for games that you pay for while it is active, also if they end later.",
  },
};
