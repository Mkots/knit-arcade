/** The words for each stable code of the backend. */
export const failureTexts = {
  en: {
    invalid_request: "The arcade did not understand this. Please check what you entered.",
    sign_in_required: "Please sign in to see this.",
    forbidden: "This is not open to you.",
    account_blocked: "This account is blocked.",
    not_found: "This is not here any more.",
    idempotency_conflict: "This was already sent with other details.",
    insufficient_balance: "There are not enough beads for this.",
    rate_limited: "That was a bit fast. Please wait a moment.",
    unavailable: "The arcade cannot reach this part at the moment.",
    part_closed: "This part is closed for now.",
  },
};

/** What a section says in every other case. */
export const sectionTexts = {
  en: {
    loading: "Loading…",
    unknown: "Something got tangled here.",
    requestId: (id: string) => `Number of the request: ${id}`,
    retry: "Try again",
  },
};

/** A list that is read page by page. */
export const listTexts = {
  en: {
    more: "Show more",
    moreFailed: "More entries cannot be shown at the moment.",
  },
};
