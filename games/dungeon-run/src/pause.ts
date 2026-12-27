import { createCountdown } from "./countdown.ts";
import { element, heading, setText } from "./elements.ts";
import type { Part } from "./model.ts";

/** The connection is lost, and the run waits for it. */
export function createPause(): Part {
  const title = heading("h2");
  const timeLeft = element("p");
  const countdown = createCountdown(timeLeft);
  return {
    element: element("section", { class: "panel" }, title, timeLeft),
    show: ({ state, language: { texts } }) => {
      if (state.stage !== "paused") return countdown.stop();
      setText(title, texts.paused.title);
      countdown.start(state.endsAt, texts.paused.text);
    },
  };
}
