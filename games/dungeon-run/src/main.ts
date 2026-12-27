import type { Command, Direction } from "@knit-arcade/dungeon-run-server/messages";
import { DUNGEON_RUN_VERSION } from "@knit-arcade/dungeon-run-server/messages";
import {
  connectToHost,
  type GameConnection,
  type GamePreferences,
  GameSdkError,
  type GameProgress,
  type PurchaseKind,
} from "@knit-arcade/game-sdk";

import { type ClientEvent, type ClientState, canPlay, reduce, START } from "./client-state.ts";
import { createControls } from "./controls.ts";
import { element } from "./elements.ts";
import { createFloor } from "./floor.ts";
import { createJournalKeeper } from "./journal-saving.ts";
import { createLeaving } from "./leaving.ts";
import type { Model, Part } from "./model.ts";
import { createOffer } from "./offer.ts";
import { createPause } from "./pause.ts";
import { applyPreferences, DEFAULT_PREFERENCES } from "./preferences.ts";
import { createLoading, createProblem } from "./problem.ts";
import { createResult } from "./result.ts";
import { createRunScreen } from "./run-screen.ts";
import { chooseSound, createSounds } from "./sounds.ts";
import { createStart } from "./start.ts";
import { createSwitch } from "./switch.ts";
import { createTutorial } from "./tutorial.ts";

type ScreenName = "loading" | "start" | "run" | "result" | "problem";

/** The page closes the frame when nothing was ready after 60 seconds. Reading must not lead to that. */
const READY_AFTER_MS = 45_000;

const root = document.documentElement;
let state: ClientState = START;
let preferences: GamePreferences = DEFAULT_PREFERENCES;
let language = applyPreferences(root, preferences);
let progress: GameProgress | undefined;
/** Until the start screen can be shown. */
let isPreparing = true;
let lastDirection: Direction = "up";

const connected = await connect();
const { play, purchases, storage } = connected ?? {};

const journal = createJournalKeeper({ storage, onChange: update });
const sounds = createSounds();
const tutorial = createTutorial(() => {
  if (!journal.journal().tutorialClosed) void journal.remember({ tutorialClosed: true });
});
const controls = createControls({
  send: (command) => {
    if (play === undefined) throw new Error("Nothing can be played without the platform");
    if (command.kind === "move") lastDirection = command.direction;
    return play.command(command);
  },
  canPlay: () => canPlay(state) && !tutorial.isOpen(),
  now: () => performance.now(),
  wait: (run, milliseconds) => void setTimeout(run, milliseconds),
});
const floor = await createFloor({
  choose: (command: Command) => controls.choose(command),
  chooseFar: () => {
    if (canPlay(state)) dispatch({ type: "refused", reason: "far" });
  },
});
const leave = (): void =>
  void play?.exit().catch(() => dispatch({ type: "changed", isLeaving: false }));
const parts: readonly Part[] = [
  tutorial,
  createSwitch(
    {
      loading: createLoading(),
      start: createStart({
        start: requestRun,
        openTutorial: tutorial.open,
        chooseColour: (heroColour) => void journal.remember({ heroColour }),
      }),
      run: createRunScreen({
        floor,
        choose: (command) => controls.choose(command),
        askToLeave: () => dispatch({ type: "changed", isLeaving: true }),
        openTutorial: tutorial.open,
        panels: {
          paused: createPause(),
          offered: createOffer({ accept: () => void buy("continue"), decline: leave }),
          leaving: createLeaving({
            leave,
            stay: () => dispatch({ type: "changed", isLeaving: false }),
          }),
        },
      }),
      result: createResult({
        again: () => {
          if (state.mode === "demo") requestRun();
          else void buy("extra_attempt");
        },
        toStart: () => dispatch({ type: "left" }),
      }),
      problem: createProblem(requestRun),
    },
    chooseScreen,
  ),
];
document.querySelector("#game")?.replaceChildren(...parts.map((part) => part.element));
update();

if (connected !== undefined) await begin(connected);

/** Without a page around the game, there is nobody to play with. */
async function connect(): Promise<GameConnection | undefined> {
  const loading = element("output", { class: "loading" }, language.texts.loading);
  document.querySelector("#game")?.replaceChildren(loading);
  try {
    const connection = await connectToHost({
      trustedHostOrigins: import.meta.env.VITE_TRUSTED_HOST_ORIGINS.split(","),
      capabilities: ["play", "purchases", "storage", "progress", "preferences"],
    });
    if (connection.play !== undefined) return connection;
    state = reduce(state, { type: "problem", problem: "not_connected" });
  } catch (error) {
    const isOutside =
      error instanceof GameSdkError && ["not_embedded", "untrusted_host"].includes(error.code);
    state = reduce(state, { type: "problem", problem: isOutside ? "not_connected" : "no_answer" });
  }
  return undefined;
}

async function begin(connection: GameConnection): Promise<void> {
  listen(connection);
  await Promise.all([journal.load(), loadProgress(connection)]);
  isPreparing = false;
  update();
  if (state.stage !== "start") return;
  if (!journal.journal().tutorialClosed) tutorial.open();
  setTimeout(() => {
    if (state.stage === "start" && state.view === undefined) requestRun();
  }, READY_AFTER_MS - performance.now());
}

/** Without an answer, the part for quests and achievements is missing. */
async function loadProgress({ progress: group }: GameConnection): Promise<void> {
  group?.onUpdated((changed) => {
    progress = changed;
    update();
  });
  const first = await group?.list().catch(() => undefined);
  progress ??= first;
}

function listen(connection: GameConnection): void {
  connection.onSessionEnded(() => dispatch({ type: "problem", problem: "closed" }));
  connection.preferences?.onChanged((changed) => {
    preferences = changed;
    language = applyPreferences(root, preferences);
    sounds.allow(preferences.sound);
    update();
  });
  const events = connection.play;
  if (events === undefined) return;
  events.on("started", ({ mode }) => {
    controls.reset();
    dispatch({ type: "started", mode });
  });
  events.on("state", ({ lastSeq, view }) => {
    dispatch({ type: "state", view });
    controls.handled(lastSeq, true);
  });
  events.on("command_handled", ({ lastSeq, refused }) => {
    if (refused !== null) dispatch({ type: "refused", reason: refused });
    if (refused === "blocked") floor.bump(lastDirection);
    controls.handled(lastSeq, refused === null);
  });
  events.on("paused", ({ remainingMs }) => {
    dispatch({ type: "paused", endsAt: endOf(remainingMs) });
  });
  events.on("resumed", () => {
    controls.reset();
    dispatch({ type: "resumed" });
  });
  events.on("continue_offered", ({ remainingMs }) => {
    dispatch({ type: "offered", endsAt: endOf(remainingMs) });
  });
  events.on("ended", ({ outcome, score }) => {
    dispatch({ type: "ended", outcome, score });
    if (outcome === "failed") return;
    void journal.remember({ runsAdded: 1, deepestFloor: state.view?.floor ?? 0 });
  });
}

/** The instant when so much time is over. */
function endOf(remainingMs: number): number {
  return performance.now() + remainingMs;
}

function requestRun(): void {
  dispatch({ type: "started", mode: state.mode });
  play?.ready(DUNGEON_RUN_VERSION).catch(() => dispatch({ type: "problem", problem: "no_answer" }));
}

/** The platform asks the player. Its next event shows what was bought. */
async function buy(kind: PurchaseKind): Promise<void> {
  if (purchases === undefined || state.purchase === "asking") return;
  dispatch({ type: "changed", purchase: "asking" });
  const { stage } = state;
  const result = await purchases.request(kind).catch(() => undefined);
  // The offer can be over before the answer, and then it does not matter.
  if (result?.status === "completed" || state.stage !== stage) return;
  dispatch({ type: "changed", purchase: result?.reason ?? "unavailable" });
}

function dispatch(event: ClientEvent): void {
  const { news, stage } = state;
  state = reduce(state, event);
  if (state.stage !== stage) controls.releaseAll();
  update();
  if (state.news === undefined || state.news === news) return;
  const sound = chooseSound(state.news);
  if (sound !== undefined) sounds.play(sound);
}

function update(): void {
  const model: Model = {
    state,
    isPreparing,
    journal: journal.journal(),
    isJournalFailed: journal.hasFailed(),
    progress,
    language,
    preferences,
    hasPurchases: purchases !== undefined,
    isPictured: floor.isPictured,
  };
  for (const part of parts) part.show(model);
}

function chooseScreen({ state: { stage }, isPreparing: isLoading }: Model): ScreenName {
  if (stage === "problem" || stage === "ended") return stage === "ended" ? "result" : stage;
  if (isLoading || stage === "loading") return "loading";
  return stage === "start" ? "start" : "run";
}

/** What the browser does with these keys on such a control is more important. */
function belongsToControl({ key, target }: KeyboardEvent): boolean {
  return key === " " && target instanceof Element && target.closest("button, summary") !== null;
}

window.addEventListener("keydown", (event) => {
  if (state.stage !== "playing" || event.ctrlKey || event.metaKey || event.altKey) return;
  if (belongsToControl(event) || tutorial.isOpen()) return;
  if (controls.keyDown(event.key)) event.preventDefault();
});
window.addEventListener("keyup", ({ key }) => controls.keyUp(key));
window.addEventListener("blur", controls.releaseAll);
