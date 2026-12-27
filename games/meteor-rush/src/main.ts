import { connectToHost, type Play, type PurchaseKind, type Purchases } from "@knit-arcade/game-sdk";
import { FIELD, METEOR_RUSH_VERSION } from "@knit-arcade/meteor-rush-server/messages";

import { createAnnouncer, describeNews } from "./announcer.ts";
import { type ClientEvent, type ClientState, reduce, startState } from "./client-state.ts";
import { createControls, type Timer } from "./controls.ts";
import { createGuide } from "./guide.ts";
import { type Choice, createPanel } from "./panel.ts";
import { applyPreferences, DEFAULTS } from "./preferences.ts";
import { describePanel } from "./screen.ts";
import { createSounds, findSound } from "./sounds.ts";
import { createStatus } from "./status.ts";

const COUNTDOWN_MS = 250;

const timer: Timer = {
  now: () => performance.now(),
  after: (milliseconds, run) => void setTimeout(run, milliseconds),
};
let state: ClientState = startState;
let settings = applyPreferences(DEFAULTS);
let play: Play | undefined;
let purchases: Purchases | undefined;

const sounds = createSounds();
const announcer = createAnnouncer();
const guide = createGuide();
const panel = createPanel(choose);
const status = createStatus(() => dispatch({ type: "leave_asked" }));
const field = document.createElement("div");
const controls = createControls({
  timer,
  isSteerable: () => state.phase === "playing",
  send: (command) => {
    // A refused command has no effect, and the next state shows it.
    play?.command(command).accepted.catch(() => {});
    dispatch({ type: "steered" });
  },
});

function dispatch(event: ClientEvent): void {
  const before = state;
  state = reduce(state, event, timer.now());
  const sound = findSound(before, state);
  if (sound !== undefined) sounds.play(sound);
  const news = describeNews(before, state, settings.texts, timer.now());
  if (news !== undefined) announcer.announce(news);
  render();
  // The rules only know the last command, and a key may have been pressed or released meanwhile.
  if (state.phase === "playing" && before.phase !== "playing") controls.repeat();
}

function render(): void {
  const { texts } = settings;
  const isPlaying = state.phase === "playing" || state.phase === "paused";
  field.setAttribute("aria-label", texts.field);
  field.classList.toggle("dimmed", state.phase !== "playing");
  status.show(state.view, isPlaying && !state.isAskedToLeave, texts);
  guide.show(!state.hasSteered && ["loading", "playing"].includes(state.phase), texts);
  const hadFocus = panel.element.contains(document.activeElement);
  panel.show(describePanel(state, texts, timer.now()));
  if (hadFocus && panel.element.hidden) field.focus();
}

function choose(choice: Choice): void {
  switch (choice) {
    case "continue":
    case "extra_attempt":
      return buy(choice);
    case "exit":
      dispatch({ type: "leave_confirmed" });
      play?.exit().catch(() => dispatch({ type: "leave_failed" }));
      return;
    case "play_on":
      return dispatch({ type: "leave_dismissed" });
    case "another_demo":
      return startRun();
  }
}

/** Only asks. The arcade asks the player, and the next state says that something was bought. */
function buy(kind: PurchaseKind): void {
  dispatch({ type: "purchase_asked", kind });
  const answer = purchases?.request(kind) ?? Promise.reject(new Error("There are no purchases"));
  answer.then(
    (result) => dispatch({ type: "purchase_answered", kind, result }),
    () => {
      const result = { status: "declined", reason: "unavailable" } as const;
      dispatch({ type: "purchase_answered", kind, result });
    },
  );
}

function startRun(): void {
  // If the start is refused, the arcade explains it.
  play?.ready(METEOR_RUSH_VERSION).catch(() => {});
}

function listen(session: Play): void {
  session.on("started", (payload) => dispatch({ type: "started", payload }));
  session.on("state", ({ view }) => dispatch({ type: "state", view }));
  session.on("paused", (payload) => dispatch({ type: "paused", payload }));
  session.on("resumed", () => dispatch({ type: "resumed" }));
  session.on("continue_offered", (payload) => dispatch({ type: "continue_offered", payload }));
  session.on("ended", (payload) => dispatch({ type: "ended", payload }));
}

/** Keys work wherever the focus is in the game, and a pointer only on the field. */
function listenToPlayer(): void {
  const pointTo = ({ clientX }: PointerEvent): void => {
    const { left, width } = field.getBoundingClientRect();
    controls.point(((clientX - left) / width) * FIELD.width);
  };
  field.addEventListener("pointerdown", (event) => {
    // A finger may leave the field while it steers.
    field.setPointerCapture(event.pointerId);
    pointTo(event);
  });
  field.addEventListener("pointermove", pointTo);
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape" && state.isAskedToLeave) dispatch({ type: "leave_dismissed" });
    // Otherwise the arrow keys would scroll a panel.
    if (controls.press(event.code)) event.preventDefault();
  });
  window.addEventListener("keyup", ({ code }) => controls.release(code));
  window.addEventListener("blur", () => {
    controls.loseFocus();
    render();
  });
  window.addEventListener("focus", render);
  for (const type of ["pointerdown", "keydown"]) {
    window.addEventListener(type, () => sounds.unlock(), { capture: true });
  }
}

function buildPage(): void {
  field.className = "field";
  field.tabIndex = 0;
  // Tells a screen reader to pass the arrow keys on.
  field.setAttribute("role", "application");
  field.setAttribute("aria-describedby", guide.element.id);
  const stage = document.createElement("div");
  const overlay = document.createElement("div");
  stage.className = "stage";
  overlay.className = "overlay";
  overlay.append(panel.element, guide.element);
  stage.append(field, overlay);
  document.querySelector("#game")?.append(status.element, stage, announcer.element);
  setInterval(() => {
    if (state.phase === "paused" || state.phase === "offer") render();
  }, COUNTDOWN_MS);
}

const readPicture = () => ({ ...state, ...settings });

async function start(): Promise<void> {
  buildPage();
  render();
  try {
    const connection = await connectToHost({
      trustedHostOrigins: import.meta.env.VITE_TRUSTED_HOST_ORIGINS.split(","),
      capabilities: ["play", "purchases", "preferences"],
    });
    ({ play, purchases } = connection);
    connection.preferences?.onChanged((preferences) => {
      settings = applyPreferences(preferences);
      sounds.setEnabled(settings.hasSound);
      render();
    });
  } catch {
    play = undefined;
  }
  if (play === undefined) return dispatch({ type: "disconnected" });
  listen(play);
  listenToPlayer();
  const { createField } = await import("./field.ts");
  await createField(field, readPicture, timer.now);
  startRun();
}

void start();
