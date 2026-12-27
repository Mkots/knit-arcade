export const questTexts = {
  en: {
    title: "Daily quests",
    rule: "Three small goals for today, chosen from how you played lately. Every paid game counts, whatever its stake.",
    guest:
      "With an account you also get three quests a day: small goals that fit how you play. Each one brings stitches and XP.",
    empty:
      "No game is offered at the moment, so there are no quests. Please come back later today.",
    left: (duration: string) => `New quests in ${duration}`,
    progress: (progress: string, target: string) => `${progress} of ${target}`,
    progressOf: (quest: string) => `Progress of: ${quest}`,
    reward: (stitches: string, xp: string) => `Reward: ${stitches} and ${xp} XP`,
    completed: "Completed, and the reward is yours",
    replacement: "You can replace one of them today.",
    noReplacement: "You have replaced a quest today. Tomorrow you can do it again.",
    replace: "Replace",
    replaceQuest: (quest: string) => `Replace: ${quest}`,
    replaced: (quest: string) => `Your new quest: ${quest}`,
  },
};

export const difficultyTexts = { en: { easy: "Easy", medium: "Medium", hard: "Hard" } };

/** Why a quest was chosen, by its stable code. */
export const questReasonTexts = {
  en: {
    usual_day: "Chosen because it fits your usual day.",
    usual_result: "Chosen because it is close to your usual result.",
    favourite_game: "Chosen because you played this game most often lately.",
    rarely_played: "Chosen because you have hardly played this game lately.",
    variety: "Chosen to bring some variety into your day.",
    first_steps: "A good start until the arcade knows how you play.",
  },
};

export const replaceTexts = {
  en: {
    title: "Replace this quest?",
    lost: (progress: string) => `You lose its progress: ${progress}.`,
    nothingLost: "It has no progress yet, so you lose nothing.",
    rule: "Another quest of the same difficulty takes its place. It only counts games that you start from then on. You can do this once a day.",
    confirm: "Replace it",
    cancel: "Keep it",
    running: "Looking for another quest…",
  },
};

/** For each code that a replacement can be refused with: why, and what the player can do. */
export const replaceRefusalTexts = {
  en: {
    invalid_request: "The arcade did not understand this. Please load the page again.",
    sign_in_required: "You are not signed in any more. Please sign in and try again.",
    account_blocked: "This account is blocked, so its quests cannot be replaced.",
    not_found: "This quest is not here any more. The page shows the current ones.",
    quest_completed: "This quest is completed already. Its reward is yours.",
    quest_day_over: "A new day has started, and new quests are there.",
    replacement_used: "You have replaced a quest today already.",
    no_other_quest:
      "There is no other quest that would fit at the moment. You can still replace one later today.",
    idempotency_conflict: "This was already used for another quest. Please load the page again.",
    unavailable: "The arcade does not answer at the moment. Please try again.",
    unknown: "Something got tangled here. Please try again.",
  },
};

/** With the result of a game that completed quests. */
export const questNewsTexts = {
  en: {
    completed: (quest: string) => `Quest completed: ${quest}`,
    reward: (stitches: string, xp: string) => `You received ${stitches} and ${xp} XP.`,
  },
};
