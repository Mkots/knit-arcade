import { type GameProgress, GameSdkError, type Progress } from "@knit-arcade/game-sdk";

import type { ClientState } from "./client-state.ts";
import { create, createButton } from "./dom.ts";
import type { Texts } from "./texts/index.ts";

type Content =
  | { readonly status: "loading" | "guest" | "failed" }
  | { readonly status: "loaded"; readonly progress: GameProgress };

/** The quests and achievements beside the board. Nothing here touches the attempt. */
// [impl:memory-grid/fr-014#1]
export function createProgress(progress: Progress | undefined) {
  const summary = create("summary");
  const body = create("div", { class: "progress-body" });
  const element = create("details", { class: "progress" }, summary, body);
  let content: Content = { status: "loading" };
  let isDemo = false;
  let shownTexts: Texts | undefined;

  function render(): void {
    if (shownTexts === undefined) return;
    summary.textContent = shownTexts.progress;
    body.replaceChildren(...describe(isDemo ? { status: "guest" } : content, shownTexts, load));
  }
  function change(next: Content): void {
    content = next;
    render();
  }
  function load(): void {
    if (progress === undefined) return change({ status: "guest" });
    change({ status: "loading" });
    progress.list().then(
      (loaded) => change({ status: "loaded", progress: loaded }),
      (error: unknown) => {
        const isGuest = error instanceof GameSdkError && error.code === "sign_in_required";
        change({ status: isGuest ? "guest" : "failed" });
      },
    );
  }
  progress?.onUpdated((updated) => change({ status: "loaded", progress: updated }));
  load();

  return {
    element,
    show: (state: ClientState, texts: Texts): void => {
      // A demo has no account, and the platform answers with empty lists.
      const isNowDemo = "mode" in state ? state.mode === "demo" : isDemo;
      if (texts === shownTexts && isNowDemo === isDemo) return;
      shownTexts = texts;
      isDemo = isNowDemo;
      render();
    },
  };
}

function describe(content: Content, texts: Texts, load: () => void): Node[] {
  switch (content.status) {
    case "loading":
      return [create("p", { text: texts.progressLoading })];
    case "guest":
      return [create("p", { text: texts.progressGuest })];
    case "failed":
      return [
        create("p", { text: texts.progressFailed, attributes: { role: "alert" } }),
        createButton(texts.tryAgain, load),
      ];
    case "loaded":
      return describeLists(content.progress, texts);
  }
}

function describeLists({ quests, achievements }: GameProgress, texts: Texts): Node[] {
  if (quests.length === 0 && achievements.length === 0) {
    return [create("p", { text: texts.progressEmpty })];
  }
  const items = [
    ...quests.map((quest) =>
      describeItem({ ...quest, title: quest.text, detail: undefined }, texts),
    ),
    ...achievements.map((achievement) =>
      describeItem(
        { ...achievement, detail: `${achievement.description} ${texts.tiers[achievement.tier]}` },
        texts,
      ),
    ),
  ];
  return [create("ul", {}, ...items)];
}

interface Item {
  readonly title: string;
  readonly detail: string | undefined;
  readonly progress: number;
  readonly target: number | null;
  readonly completed: boolean;
}

function describeItem({ title, detail, progress, target, completed }: Item, texts: Texts): Node {
  const count =
    completed || target === null ? texts.progressDone : texts.progressCount(progress, target);
  const bar =
    target === null
      ? []
      : [
          create("progress", {
            attributes: {
              max: String(target),
              value: String(Math.min(progress, target)),
              "aria-label": title,
            },
          }),
        ];
  return create(
    "li",
    {},
    create("strong", { text: title }),
    ...(detail === undefined ? [] : [create("span", { text: detail })]),
    ...bar,
    create("span", { class: "count", text: count }),
  );
}
