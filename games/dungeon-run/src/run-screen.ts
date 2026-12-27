import type { Command } from "@knit-arcade/dungeon-run-server/messages";

import { button, element, heading, setText } from "./elements.ts";
import type { Model, Part } from "./model.ts";
import { createPad } from "./pad.ts";
import { createStatus } from "./status.ts";
import { createSwitch } from "./switch.ts";
import { createNews, createWords } from "./words.ts";

type PanelName = "paused" | "offered" | "leaving";

interface RunScreenOptions {
  readonly floor: Part;
  readonly choose: (command: Command) => void;
  readonly askToLeave: () => void;
  readonly openTutorial: () => void;
  readonly panels: Readonly<Record<PanelName, Part>>;
}

/** Everything that is on the screen during a run. */
export function createRunScreen(options: RunScreenOptions): Part {
  const title = heading("h1", { class: "only-heard" });
  const leave = button(options.askToLeave);
  const howTo = button(options.openTutorial);
  const tools = element("div", { class: "tools" }, leave, howTo);
  const status = createStatus();
  const news = createNews();
  const pad = createPad(options.choose);
  const words = createWords();
  const panel = createSwitch(options.panels, choosePanel, title);
  const parts = [status, options.floor, news, pad, words, panel];

  return {
    element: element(
      "section",
      { class: "run" },
      title,
      status.element,
      options.floor.element,
      news.element,
      pad.element,
      tools,
      words.element,
      panel.element,
    ),
    show: (model) => {
      const { state, language } = model;
      const { texts } = language;
      setText(title, state.view === undefined ? "" : texts.screen(state.view.floor));
      setText(leave, texts.controls.leave);
      setText(howTo, texts.start.howTo);
      const isRunning = state.stage === "playing" || state.stage === "paused";
      leave.setAttribute("aria-disabled", String(!isRunning || state.isLeaving));
      for (const part of parts) part.show(model);
    },
  };
}

function choosePanel({ state: { stage, isLeaving } }: Model): PanelName | undefined {
  if (isLeaving) return "leaving";
  return stage === "paused" || stage === "offered" ? stage : undefined;
}
