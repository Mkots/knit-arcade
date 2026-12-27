export const playTexts = {
  en: {
    refused: "This game cannot be opened",
    invalid: "Its registration is not valid.",
    unavailable: "The arcade cannot find its list of games right now.",
    close: "Close the game",
    loading: "Connecting…",
    connected: "Connected",
    closed: "The game is closed",
    untrusted_origin: "This game comes from a place that the arcade does not trust",
    platform_origin: "This game must not share the address of the arcade",
    timeout: "The game did not answer in time",
    unsupported_version: "The game does not fit this version of the arcade",
  },
};

/** The page of a game that plays sessions on the Game Server. */
export const sessionTexts = {
  en: {
    loading: "The game is loading…",
    loadingPaid: "The game is loading. Nothing is charged yet.",
    starting: "The game begins…",
    demo: "You are playing a demo. Nothing of it is kept.",
    paid: "You are playing. The result counts.",
    paused: "The connection is lost. The game waits for it.",
    offered: "The game waits for your decision.",
    idle: "The game did not begin",
    ended: "The game is over",
    closed: "The game is closed",
    leave: "Leave the game",
    tryAgain: "Try again",

    leaveTitle: "Leave the game?",
    leaveText: "The session ends with its present score. You cannot return to it.",
    leaveConfirm: "End the session",
    leaveCancel: "Keep playing",

    notReady: "The game did not get ready",
    notReadyText: "It took longer than a minute.",
    nothingCharged: "Nothing was charged.",
    replaced: "The game goes on elsewhere",
    replacedText: "You opened the same session in another tab or on another device.",
    leftText: "You can open it again at any time.",
    notAvailable: "This session cannot be opened again",
    notAvailableText:
      "The game is not available any more. The session ends with its present score.",
  },
};

/** Why no session began, by the code of the platform or of the connection. */
export const reasonTexts = {
  en: {
    other: "Something is in the way. Please try again in a moment.",
    unavailable:
      "The arcade does not answer right now. Trying again never charges the same game twice.",
    unreachable: "The game table does not answer right now. Please try again in a moment.",
    unconfirmed: "The game could not begin in time. Your beads come back.",
    outdated:
      "This page does not fit the game any more. Please load it again. Beads that you paid come back.",
    server_full: "Every seat is taken. Please try again in a moment.",
    demo_limit: "Every seat for demos is taken. Please try again in a moment.",
    game_unavailable: "This game is being mended. Please try again in a moment.",
    arena_full: "Every seat is taken. Please try again in a moment.",
    insufficient_balance: "You do not have enough beads for this stake.",
    session_open: "You have an open session in another game. Finish it first.",
    game_not_available: "This game is not available any more.",
    tournament_not_available: "This tournament does not take this game right now.",
    rate_limited: "That were many games in a short time. Please wait a minute.",
    part_closed: "Games for beads are closed right now.",
    account_blocked: "This account cannot play for beads.",
    sign_in_required: "You are not signed in any more.",
  },
};

export const resultTexts = {
  en: {
    title: "Your result",
    waiting: "The beads are being counted…",
    late: "The beads are still being counted. You will find the value in your history.",
    history: "Look at this game in your history",
    demo: "This was a demo, so nothing of it is kept.",
    again: "Play another demo",
    signIn: "Sign in to play for beads",
  },
};

/** The question before a game may charge something. */
export const purchaseTexts = {
  en: {
    continue: "Buy another try?",
    continueText: (game: string) => `The same game of ${game} goes on where you were defeated.`,
    extra_attempt: "Buy another attempt?",
    extra_attemptText: (game: string) =>
      `A new game of ${game} begins with the same stake as the one before.`,
    price: "Price",
    balance: "Your balance",
    confirm: (price: string) => `Buy for ${price}`,
    refuse: "No, thanks",
    tooExpensive: "You do not have enough beads for this.",
    close: "Close",
  },
};
