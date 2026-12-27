import { element, setText } from "./elements.ts";
import type { Part } from "./model.ts";

/** What the game remembers, and whether it could be saved. */
export function createJournalPage(): Part {
  const title = element("h2");
  const text = element("p");
  const failure = element("output", { class: "note" });
  return {
    element: element("section", { class: "journal" }, title, text, failure),
    show: ({ journal, isJournalFailed, language: { texts } }) => {
      setText(title, texts.journal.title);
      setText(
        text,
        journal.runs === 0
          ? texts.journal.empty
          : texts.journal.runs(journal.runs, journal.deepestFloor),
      );
      setText(failure, isJournalFailed ? texts.journal.notSaved : "");
    },
  };
}
