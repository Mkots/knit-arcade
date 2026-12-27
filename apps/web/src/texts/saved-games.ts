export const savedGamesTexts = {
  en: {
    title: "Saved games",
    intro: "What games remember about you. You can delete it, and the game starts anew.",
    empty: "No game has saved anything yet.",
    savedAt: "Last saved",
    size: "Size",
    delete: "Delete",
    deleteThis: (title: string) => `Delete the saved game of ${title}`,
    question: (title: string) => `Delete the saved game of ${title}?`,
    warning: "It is gone for good, on all of your devices. Your beads, items and results stay.",
    keep: "Keep it",
    confirm: "Delete for good",
    deleted: (title: string) => `The saved game of ${title} is deleted.`,
  },
};
