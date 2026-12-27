export const shopTexts = {
  en: {
    views: "Parts of the shop",
    forSale: "For sale",
    collection: "Your collection",
    filter: "Which items are shown",
    all: "Everything",
    balance: (stitches: string) => `You have ${stitches}.`,
    closed: "The shop is closed for a while. You can look around, and buy again later.",
    empty: "Nothing is for sale right now. Purl is knitting something new.",
    emptyType: "Nothing of this kind is for sale right now.",
    noScript: "Buying an item needs JavaScript, which is switched off in this browser.",
    price: "Price",
    rarity: "Rarity",
    kind: "Kind",
    until: "For sale until",
    buy: "Buy",
    buyItem: (item: string) => `Buy ${item}`,
    missing: (stitches: string) => `You need ${stitches} more.`,
    signIn: "Sign in to buy",
    signInFor: (item: string) => `Sign in to buy ${item}`,
    owned: "You own this",
    choose: "Choose your look",
    chooseWith: (item: string) => `Choose your look with ${item}`,
  },
};

export const itemTypeTexts = {
  en: { avatar: "Avatar", frame: "Frame", background: "Background" },
};

export const itemGroupTexts = {
  en: { avatar: "Avatars", frame: "Frames", background: "Backgrounds" },
};

export const rarityTexts = { en: { common: "Common", rare: "Rare", epic: "Epic" } };

export const collectionTexts = {
  en: {
    empty: "There is nothing here yet.",
    purchase: "Bought on",
    level: "Reward for a level, from",
    starter: "Part of the starter set",
  },
};

export const purchaseTexts = {
  en: {
    title: (item: string) => `Buy ${item}?`,
    now: "You have",
    afterwards: "Afterwards you have",
    confirm: (price: string) => `Buy for ${price}`,
    cancel: "Close",
    running: "The purchase is running…",
    bought: (item: string) => `${item} is yours now.`,
    failed: (item: string, reason: string) => `${item} was not bought. ${reason}`,
  },
};

/** For each code that a purchase can be refused with: why, and what the player can do. */
export const refusalTexts = {
  en: {
    invalid_request: "The arcade did not understand this. Please load the page again.",
    sign_in_required: "You are not signed in any more. Please sign in and try again.",
    account_blocked: "This account is blocked, so it cannot buy anything.",
    idempotency_conflict:
      "This was already used for another purchase. Close this window and start again.",
    part_closed: "The shop is closed for a while. Please come back later.",
    item_not_for_sale: "This item is not for sale any more. Have a look at the others.",
    already_owned: "You own this item already. You can choose it for your look.",
    unavailable:
      "The arcade does not answer at the moment. Please try again. You never pay twice for it.",
    unknown: "Something got tangled here. Please try again. You never pay twice for it.",
  },
};

/** The same for the codes whose answer names an amount. */
export const amountRefusalTexts = {
  en: {
    price_changed: (price: string) =>
      `The price has changed. It is ${price} now. Confirm again if that is fine.`,
    insufficient_balance: (missing: string) =>
      `You need ${missing} more. Games, tournaments and active days bring you stitches.`,
  },
};
