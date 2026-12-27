export const tournamentListTexts = {
  en: {
    description:
      "Tournaments of Knit Arcade: which ones are running, what an entry costs, and what the first three places win.",
    running: "Running now",
    noRunning: "No tournament is running at the moment.",
    closing: "Counting the results",
    scheduled: "Coming next",
    noScheduled: "No tournament is planned at the moment.",
    ended: "Ended in the last 30 days",
    noEnded: "No tournament has ended in the last 30 days.",
    entered: "You take part",
  },
};

/** What the list and the page of a tournament have in common. */
export const tournamentTexts = {
  en: {
    daily: "Daily tournament",
    weekly: "Weekly tournament",
    free: "Special tournament",
    scheduled: "Not started yet",
    running: "Running",
    closing: "Counting the results",
    finalized: "Finished",
    cancelled: "Cancelled",
    state: "State",
    games: "Games",
    starts: "Starts",
    ends: "Ends",
    entry: "Entry",
    pool: "Pool",
    prizes: "Prizes",
    noPrizes: "Known as soon as three players have entered",
    participants: "Players",
    place: (place: string, prize: string) => `${place}. ${prize}`,
  },
};

export const tournamentPageTexts = {
  en: {
    title: "Tournament",
    unavailable: "The arcade cannot show this tournament right now.",
    outdated: "The arcade cannot be reached at the moment, so this page may be out of date.",
    description: (games: string, entry: string, starts: string, ends: string) =>
      `A tournament with ${games}. The entry costs ${entry}. From ${starts} to ${ends} UTC.`,
    facts: "About this tournament",
    startsIn: "Starts in",
    endsIn: "Time left",
    too_few_participants:
      "This tournament was cancelled, because fewer than three players had a valid attempt. Every entry was returned.",
    administrator: "The arcade cancelled this tournament. Every entry was returned.",
    closing: "The time is over. The last open games still count, and then the places are final.",
    withdrawnGame: "not available at the moment",
    all: "All tournaments",
  },
};

export const tournamentRuleTexts = {
  en: {
    title: "The rules",
    stake: "Every attempt costs its own stake.",
    score: "The stake does not change the score.",
    sum: "All attempts are added, so more attempts can give a higher score.",
    refund: "An entry is only returned if the tournament is cancelled.",
  },
};

export const standingsTexts = {
  en: {
    provisional: "Standings",
    final: "Final places",
    hint: "These places are provisional. They follow the games within seconds.",
    empty: "Nobody has a valid attempt yet.",
    noPlaces: "Nobody reached a place.",
    place: "Place",
    player: "Player",
    score: "Score",
    prize: "Prize",
    you: "You",
    formerPlayer: "Former player",
    attempt: "attempt",
    attempts: "attempts",
  },
};

/** What belongs to the player who looks at the page. */
export const ownEntryTexts = {
  en: {
    title: "Your entry",
    guest: "With an account you can enter and play for the pool.",
    signIn: "Sign in to enter",
    unknown: "The arcade does not know who you are right now, so you cannot enter.",
    later: "You can enter as soon as the tournament has started.",
    over: "The time to enter is over.",
    enter: (price: string) => `Enter for ${price}`,
    noScript: "Entering needs JavaScript, which is switched off in this browser.",
    entered: "You take part. Every game that you play from this page counts.",
    paid: "You paid",
    returned: "It was returned to you.",
    attempts: "Valid attempts",
    score: "Your score",
    place: "Your place",
    noPlace: "None yet",
    noFinalPlace: "None, because no attempt was valid",
    prize: "Your prize",
    part_closed: "Entries are closed for a while. Please come back later.",
    insufficient_balance: "Your beads do not cover the entry.",
    refill: "Go to the daily refill",
    missingSessions: (sessions: string) =>
      `Before your first entry, finish ${sessions} more that you play for beads.`,
    session: "game",
    sessions: "games",
  },
};

export const entryDialogTexts = {
  en: {
    title: (tournament: string) => `Enter ${tournament}?`,
    price: "The entry costs",
    now: "You have",
    afterwards: "Afterwards you have",
    unknownBalance: "Not known right now",
    confirm: (price: string) => `Enter for ${price}`,
    cancel: "Close",
    running: "Your entry is on its way…",
    entered: (tournament: string) => `You take part in ${tournament} now.`,
    failed: (tournament: string, reason: string) => `Your entry for ${tournament}: ${reason}`,
    price_changed: (price: string) =>
      `The entry has changed. It is ${price} now. Confirm again if that is fine.`,
  },
};

/** For each code that an entry can be refused with: why, and what the player can do. */
export const entryRefusalTexts = {
  en: {
    invalid_request: "The arcade did not understand this. Please load the page again.",
    sign_in_required: "You are not signed in any more. Please sign in and try again.",
    account_blocked: "This account is blocked, so it cannot enter.",
    not_found: "This tournament is not here any more.",
    idempotency_conflict:
      "This was already used for another entry. Close this window and start again.",
    part_closed: "Entries are closed for a while. Please come back later.",
    tournament_not_running: "This tournament is not running, so nobody can enter now.",
    not_enough_sessions: "You have not finished enough games for beads yet.",
    insufficient_balance: "Your beads do not cover the entry.",
    price_changed: "The entry has changed. Please load the page again to see it.",
    unavailable:
      "We do not know yet whether you are in. Please try again. You never pay twice for it.",
    unknown: "Something got tangled here. Please try again. You never pay twice for it.",
  },
};
