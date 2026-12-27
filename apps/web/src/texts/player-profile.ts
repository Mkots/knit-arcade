export const publicProfileTexts = {
  en: {
    /** The name of the page while nobody knows the player. */
    player: "Player",
    unavailable: "The arcade cannot show this player at the moment.",
    since: (month: string) => `In the arcade since ${month}`,
    noPicture: "This picture is not here right now",
    level: "Level",
    levelIn: (level: string, season: string) => `Level ${level} in ${season}`,
    games: "Games",
    noGames: "No finished games yet. The first ball of yarn is still waiting.",
    sessions: "Sessions",
    bestScore: "Best score",
    bestPerformance: "Best performance",
    tournaments: "Tournaments",
    noTournaments: "No tournaments yet. Every knitter starts with one stitch.",
    place: (place: string, participants: string) => `Place ${place} of ${participants}`,
    tournamentPages: "Pages of the tournaments",
    page: (page: string) => `Page ${page}`,
    achievements: "Achievements",
    noAchievements: "No achievements yet. There is plenty of room on the shelf.",
  },
};

export const tierTexts = { en: { bronze: "Bronze", silver: "Silver", gold: "Gold" } };

export const editorTexts = {
  en: {
    preview: "Preview",
    previewHint: "Others see your new look as soon as you save it.",
    publicPage: "See your profile as others do:",
    choose: "Choose your look",
    worn: "You wear this now",
    save: "Save your look",
    saving: "Saving your look…",
    saved: "Your new look is saved.",
    noScript: "Choosing a look needs JavaScript, which is switched off in this browser.",
    more: "Find more in the shop",
  },
};

/** Why a look was not saved, and what the player can do. The selection stays in each case. */
export const saveRefusalTexts = {
  en: {
    sign_in_required: "You are not signed in any more. Please sign in and try again.",
    account_blocked: "This account is blocked, so its look cannot be changed.",
    item_not_owned: "One of these items does not belong to you. Please choose another one.",
    item_type_mismatch: "One of these items does not fit its place. Please choose another one.",
    unavailable: "Your look was not saved, because the arcade does not answer. Please try again.",
    unknown: "Your look was not saved. Please try again.",
  },
};

export const guestProfileTexts = {
  en: {
    intro: "With an account, you get a page of your own that everybody in the arcade can visit.",
    offers: "What it has",
    look: "Your look: an avatar, a frame and a background from your collection",
    results: "Your level and your best results in each game",
    history: "Your places in tournaments, and your achievements",
    signIn: "Sign in",
    register: "Create an account",
  },
};
