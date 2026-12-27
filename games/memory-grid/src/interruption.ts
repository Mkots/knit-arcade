import { describeWaiting } from "./announcer.ts";
import type { ClientState } from "./client-state.ts";
import { create, write } from "./dom.ts";
import type { PanelContent, PanelTools } from "./panel.ts";
import { offerDemo } from "./result.ts";
import type { Texts } from "./texts/index.ts";

/** The end without a result, as after the lost connection of a demo. */
export function createLostNotice(
  { mode }: Extract<ClientState, { screen: "lost" }>,
  tools: PanelTools,
): PanelContent {
  const { texts } = tools;
  return {
    title: texts.lostTitle,
    body: [
      create("p", { text: mode === "demo" ? texts.lostDemo : texts.lostPaid }),
      ...(mode === "demo" ? offerDemo(tools) : []),
    ],
  };
}

/** Says why there is no board, or why it is closed. The announcements say the same. */
// [impl:memory-grid/fr-020#1]
export function createInterruption(arcade: string) {
  const text = create("p");
  const link = create("a", { class: "action main", attributes: { href: arcade, target: "_top" } });
  const waiting = create("div", { class: "waiting" }, text, link);

  const title = create("strong");
  const detail = create("span");
  const ribbon = create("p", { class: "ribbon" }, title, detail);

  return {
    /** Stands where the board would be. */
    waiting,
    /** Lies on the board. */
    ribbon,
    show: (state: ClientState, texts: Texts): void => {
      const sentence = describeWaiting(state, texts);
      waiting.hidden = sentence === "";
      write(text, sentence);
      write(link, texts.toArcade);
      link.hidden = !(state.screen === "unreachable" && state.reason === "not_embedded");
      ribbon.hidden = state.screen !== "paused";
      write(title, texts.paused);
      write(detail, texts.pausedDetail);
    },
  };
}
