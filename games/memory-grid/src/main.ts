import {
  connectToHost,
  type GameConnection,
  GameSdkError,
  type Play,
} from "@knit-arcade/game-sdk";
import {
  MEMORY_GRID_VERSION,
  type MemoryGridCommand,
} from "@knit-arcade/memory-grid-server/messages";

import { createAnnouncer } from "./announcer.ts";
import { createBoard } from "./board.ts";
import { type ClientEvent, type ClientState, follow, INITIAL_STATE } from "./client-state.ts";
import { create } from "./dom.ts";
import { createInterruption, createLostNotice } from "./interruption.ts";
import { createOffer } from "./offer.ts";
import { createPanel, type PanelContent, type PanelTools } from "./panel.ts";
import { DEFAULTS, followPreferences } from "./preferences.ts";
import { createProgress } from "./progress.ts";
import { createResult } from "./result.ts";
import { createSounds } from "./sounds.ts";
import { createStatus } from "./status.ts";

const platforms = import.meta.env.VITE_TRUSTED_HOST_ORIGINS.split(",");

let state: ClientState = INITIAL_STATE;
let { texts } = DEFAULTS;
let connection: GameConnection | undefined;
/** The control that had the focus is gone, so the board gets it as soon as it can be used. */
let isFocusLost = false;
let progress: ReturnType<typeof createProgress> | undefined;

const announcer = createAnnouncer();
const sounds = createSounds();
const status = createStatus();
const interruption = createInterruption(platforms[0] ?? "/");
const board = createBoard(select);
const panel = createPanel(describePanel);
const title = create("h1", { class: "only-heard", text: texts.title });
const table = create("div", { class: "table" }, board.element, interruption.ribbon);
const game = create(
  "main",
  { class: "game" },
  title,
  announcer.element,
  interruption.waiting,
  status.element,
  panel.element,
  table,
);
document.body.append(game);
render();
announcer.announce({ screen: "closed" }, state, texts);

try {
  connection = await connectToHost({
    trustedHostOrigins: platforms,
    capabilities: ["play", "purchases", "progress", "preferences"],
  });
  const { play } = connection;
  connection.onSessionEnded(() => dispatch({ type: "closed" }));
  followPreferences(connection.preferences, (applied) => {
    sounds.turn(applied.sound);
    texts = applied.texts;
    render();
  });
  progress = createProgress(connection.progress);
  game.append(progress.element);
  if (play === undefined) throw new Error("The platform does not let this game play");
  listen(play);
  dispatch({ type: "connected" });
  await play.ready(MEMORY_GRID_VERSION);
} catch (error) {
  // Without a session, only the page knows why nothing starts, and says so.
  if (state.screen !== "loading") dispatch({ type: "unreachable", reason: findReason(error) });
}

function findReason(error: unknown): "not_embedded" | "failed" {
  const isOutside =
    error instanceof GameSdkError && ["not_embedded", "untrusted_host"].includes(error.code);
  return isOutside ? "not_embedded" : "failed";
}

function listen(play: Play): void {
  play.on("started", (payload) => dispatch({ type: "started", payload }));
  play.on("state", (payload) => dispatch({ type: "state", payload }));
  play.on("command_handled", () => board.release());
  play.on("paused", () => dispatch({ type: "paused" }));
  play.on("continue_offered", (payload) => dispatch({ type: "offered", payload }));
  play.on("ended", (payload) => dispatch({ type: "ended", payload }));
}

function dispatch(event: ClientEvent): void {
  const previous = state;
  state = follow(state, event);
  board.release();
  render();
  announcer.announce(previous, state, texts);
  sounds.follow(previous, state);
}

/** Sends the selection. The board only changes with the answer of the server. */
function select(card: number): void {
  sounds.allow();
  const command: MemoryGridCommand = { kind: "open", card };
  // A refusal changes nothing, and the next state shows what is true.
  connection?.play?.command(command).accepted.catch(() => board.release());
}

function render(): void {
  title.textContent = texts.title;
  game.dataset["screen"] = state.screen;
  interruption.show(state, texts);
  status.show(state, texts);
  board.show(state, texts);
  const hadFocus = panel.element.contains(document.activeElement);
  panel.show(state, texts);
  isFocusLost ||= hadFocus && panel.element.hidden;
  if (isFocusLost && state.screen === "playing") {
    board.focus();
    isFocusLost = false;
  }
  progress?.show(state, texts);
}

function describePanel(shown: ClientState): PanelContent | undefined {
  const play = connection?.play;
  if (play === undefined) return undefined;
  const tools: PanelTools = {
    texts,
    play,
    purchases: connection?.purchases,
    getReady: () => play.ready(MEMORY_GRID_VERSION),
  };
  switch (shown.screen) {
    case "offered":
      return createOffer(shown, tools);
    case "ended":
      return createResult(shown, tools);
    case "lost":
      return createLostNotice(shown, tools);
    default:
      return undefined;
  }
}
