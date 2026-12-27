export const accountTexts = {
  en: {
    title: "Your account",
    nickname: "Nickname",
    address: "Email address",
    secret: "Password",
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
    forgotten: "Did you forget your password?",
    afterReset: "Your new password is set. Sign in with it.",
  },
};

/** Both steps of replacing a password that was forgotten. */
export const resetPasswordTexts = {
  en: {
    title: "Choose a new password",
    intro: "Enter the address of your account. You get an email with a link.",
    submit: "Send the link",
    busy: "Sending the link…",
    sent: "If this address belongs to an account, an email is on its way. Its link works for 60 minutes.",
    invalid:
      "This link does not work any more. It was used already, or it is too old. Ask for a new one here.",
    choose: "The new password signs you out on all devices.",
    secret: "New password",
    set: "Set the new password",
    setting: "Setting the new password…",
    back: "Back to the sign-in",
  },
};

export const confirmEmailTexts = {
  en: {
    title: "Confirm your address",
    intro: "One press, and this address belongs to your account.",
    submit: "Confirm the address",
    confirmed: "Your address is confirmed. Thank you!",
    already_confirmed: "Your address is confirmed already. There is nothing left to do.",
    invalid:
      "This link does not work any more. It was used already, or it is too old. You can get a new one on the page of your account.",
    taken:
      "Another account has confirmed this address before you. Your account keeps its old address.",
    account: "To your account",
  },
};

export const emailSectionTexts = {
  en: {
    title: "Email address",
    confirmed: "Confirmed",
    unconfirmed: "Not confirmed yet. You can play without it.",
    again: "Send the link for confirmation again",
    sent: "The email is on its way. Its link works for 24 hours.",
    pending: (email: string) =>
      `You asked for ${email}. It takes effect when you open the link that was sent there.`,
    explanation:
      "A new address takes effect when you confirm it there. Your present address gets a note.",
    address: "New email address",
    submit: "Change the address",
    busy: "Changing the address…",
    done: "Look into your new mailbox. The link there works for 24 hours.",
  },
};

export const passwordSectionTexts = {
  en: {
    title: "Password",
    explanation: "A new password signs you out on all other devices.",
    current: "Current password",
    next: "New password",
    submit: "Change the password",
    busy: "Changing the password…",
    done: "Your new password is set.",
  },
};

export const leaveSectionTexts = {
  en: {
    title: "Your data",
    export: "Everything that the arcade knows about you, in one file.",
    download: "Download my data",
    downloading: "Collecting your data…",
    deletion: "You can delete the account for good.",
    open: "Delete the account",
    dialog: "Delete the account for good?",
    losses: "You lose all of this at once, and nobody can bring it back:",
    lossName: "your nickname and your profile",
    lossValue: "your beads, stitches and items",
    lossProgress: "your level, achievements, places and saved games",
    backups: "Backups of the arcade contain your data until they expire.",
    submit: "Delete my account",
    busy: "Deleting the account…",
    cancel: "Keep the account",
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

export const currentPasswordFailureTexts = {
  en: {
    required: "Enter your current password.",
    too_long: "This is not your current password.",
    wrong: "This is not your current password.",
  },
};

/** What is wrong with a form as a whole. */
export const formFailureTexts = {
  en: {
    invalid_credentials: "The address or the password is wrong.",
    account_blocked: "This account is blocked until further notice.",
    account_blocked_until: (end: string) => `This account is blocked until ${end}.`,
    open_game_session: "You still have a game with a stake open. Finish it first.",
    part_closed: "No new accounts can be created at the moment. Please try again later.",
    idempotency_conflict: "You may have an account already. Try to sign in.",
    rate_limited: (minutes: number) =>
      `Too many attempts. Please wait ${minutes === 1 ? "1 minute" : `${minutes} minutes`}.`,
    unavailable: "The arcade does not answer at the moment. Please try again.",
    unexpected: "Something went wrong. Please try again.",
  },
};
