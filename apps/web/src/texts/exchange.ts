export const exchangeTexts = {
  en: {
    title: "Exchange stitches for beads",
    rate: "Rate",
    rateValue: (stitches: string, beads: string) => `${beads} for ${stitches}`,
    have: "You have",
    both: (stitches: string, beads: string) => `${stitches} and ${beads}`,
    left: "Left today",
    leftValue: (remaining: string, perDay: string) => `${remaining} of ${perDay}`,
    resets: "The limit starts again",
    largest: "Most you can exchange now",
    amount: "Stitches to exchange",
    less: "Fewer stitches",
    more: "More stitches",
    takeLargest: "Largest amount",
    exchange: "Exchange…",
    preview: (given: string, received: string) => `For ${given} you get ${received}.`,
    previewAfter: (balances: string) => `Afterwards you have ${balances}.`,
    final: "An exchange cannot be undone.",
    retry: "Try again",
  },
};

/** Why nothing can be exchanged now. */
export const exchangeStateTexts = {
  en: {
    switched_off: "The exchange is closed for a while. Please come back later.",
    limit_reached: "You have exchanged everything that is possible on one day.",
    too_few_stitches: (step: string) =>
      `You need at least ${step} for an exchange. Games, tournaments and active days bring you some.`,
  },
};

export const comparisonTexts = {
  en: {
    title: "What the same stitches buy in the shop",
    hint: "An item is usually the better use of your stitches.",
    item: "Item",
    price: "Price in the shop",
    worth: "Beads here",
    shop: "Go to the shop",
  },
};

export const confirmExchangeTexts = {
  en: {
    title: (stitches: string) => `Exchange ${stitches}?`,
    give: "You give",
    get: "You get",
    afterwards: "Afterwards you have",
    confirm: "Exchange now",
    repeat: "Repeat the exchange",
    cancel: "Close",
    running: "The exchange is running…",
    unknown:
      "We do not know yet whether the exchange was carried out. Please repeat it. Your stitches are only exchanged once.",
    open: (stitches: string) => `Go on with the exchange of ${stitches}`,
    done: (given: string, received: string) => `You exchanged ${given} and got ${received}.`,
    refused: (reason: string) => `Nothing was exchanged. ${reason}`,
    unread:
      "Your balances and your history cannot be read at the moment. Another exchange has to wait.",
    readAgain: "Read them again",
  },
};

/** Why an exchange or its preview was refused, by the stable code. */
export const exchangeRefusalTexts = {
  en: {
    invalid_request: (step: string) => `Please choose a multiple of ${step}, and at least ${step}.`,
    idempotency_conflict: "This was already used for another amount. Please start again.",
    part_closed: "The exchange is closed for a while. Please come back later.",
    quote_outdated: "The rate is another one now. Please look at the new preview.",
    exchange_limit_reached: (remaining: string) => `You can only exchange ${remaining} more today.`,
    insufficient_balance: "You do not have enough stitches for this.",
  },
};
