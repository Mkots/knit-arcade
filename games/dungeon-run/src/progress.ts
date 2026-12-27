import type { GameProgress } from "@knit-arcade/game-sdk";

import { element, setText } from "./elements.ts";
import type { Part } from "./model.ts";
import type { Texts } from "./texts/en.ts";

type Quest = GameProgress["quests"][number];
type Achievement = GameProgress["achievements"][number];

/** The quests and achievements that the platform names for this game. Without any, there is nothing to see. */
// The tag of FR-018 belongs here.
export function createProgress(): Part {
  const quests = createList();
  const achievements = createList();
  const whole = element("section", { class: "progress" }, quests.element, achievements.element);
  let shown: unknown;

  return {
    element: whole,
    show: ({ progress, language: { texts } }) => {
      if (shown === progress) return;
      shown = progress;
      quests.show(
        texts.progress.quests,
        progress?.quests.map((quest) => describeQuest(quest, texts)) ?? [],
      );
      achievements.show(
        texts.progress.achievements,
        progress?.achievements.map((achievement) => describeAchievement(achievement, texts)) ?? [],
      );
      whole.hidden = quests.element.hidden && achievements.element.hidden;
    },
  };
}

function describeQuest({ text, progress, target, completed }: Quest, texts: Texts): HTMLLIElement {
  const amount = completed ? texts.progress.done : texts.progress.amount(progress, target);
  return createItem(text, amount, completed);
}

function describeAchievement(
  { title, description, tier, progress, target, completed }: Achievement,
  texts: Texts,
): HTMLLIElement {
  const { tiers, done, amount } = texts.progress;
  const reached = completed || target === null ? done : amount(progress, target);
  const parts = [tiers[tier], reached].filter((part) => part !== "");
  return createItem(`${title}: ${description}`, parts.join(", "), completed);
}

function createItem(text: string, amount: string, isDone: boolean): HTMLLIElement {
  return element(
    "li",
    { "data-done": isDone },
    element("span", {}, text),
    " ",
    element("strong", {}, isDone ? `✓ ${amount}` : amount),
  );
}

function createList() {
  const title = element("h2");
  const list = element("ul");
  const whole = element("div", { hidden: true }, title, list);
  return {
    element: whole,
    show: (name: string, items: readonly HTMLLIElement[]): void => {
      setText(title, name);
      list.replaceChildren(...items);
      whole.hidden = items.length === 0;
    },
  };
}
