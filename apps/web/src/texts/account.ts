export const accountTexts = {
  en: {
    title: "Your account",
    nickname: "Nickname",
    address: "Email address",
    secret: "Password",
    confirmed: "Confirmed",
    unconfirmed: "Not confirmed yet. You can play without it.",
    registered: "Player since",
    unavailable: "Your account cannot be shown at the moment. Please try again in a while.",
    retry: "Try again",
  },
};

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

export const registerTexts = {
  en: {
    title: "Create an account",
    intro: "An address and a password are all it takes. The arcade knits a nickname for you.",
    passwordHint: "At least 10 characters. A short sentence is easy to remember.",
    submit: "Create the account",
    busy: "Creating the account…",
    legal: "What the arcade does with your data, and the rules of the house:",
    privacy: "Privacy policy",
    terms: "Terms",
    other: "Do you have an account already?",
    otherLink: "Sign in",
  },
};

export const signInTexts = {
  en: {
    title: "Sign in",
    intro: "Welcome back to the arcade.",
    submit: "Sign in",
    busy: "Signing in…",
    other: "Are you new here?",
    otherLink: "Create an account",
  },
};

export const signOutTexts = {
  en: {
    title: "Sign out",
    here: "Sign out on this device",
    everywhere: "Sign out on all devices",
    explanation: "On all devices means every browser in which you are signed in, also this one.",
  },
};

/** What is wrong with an address, by the broken rule. */
export const emailFailureTexts = {
  en: {
    required: "Enter your email address.",
    too_long: "This address is too long. At most 254 characters are possible.",
    invalid: "This is not a valid email address. It looks like name@example.com.",
    taken: "This address belongs to an account already. Sign in, or use another one.",
  },
};

/** What is wrong with a password, by the broken rule. */
export const passwordFailureTexts = {
  en: {
    required: "Enter a password.",
    too_short: "This password is too short. It needs at least 10 characters.",
    too_long: "This password is too long. At most 128 characters are possible.",
    common: "Many people use this password, so it is easy to guess. Choose another one.",
    equals_email: "The password must not be your address. Choose another one.",
  },
};

/** What is wrong with a form as a whole. */
export const formFailureTexts = {
  en: {
    invalid_credentials: "The address or the password is wrong.",
    account_blocked: "This account is blocked.",
    part_closed: "No new accounts can be created at the moment. Please try again later.",
    idempotency_conflict: "You may have an account already. Try to sign in.",
    rate_limited: (minutes: number) =>
      `Too many attempts. Please wait ${minutes === 1 ? "1 minute" : `${minutes} minutes`}.`,
    unavailable: "The arcade does not answer at the moment. Please try again.",
    unexpected: "Something went wrong. Please try again.",
  },
};
