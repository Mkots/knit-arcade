import { connectToHost } from "@knit-arcade/game-sdk";

import { COUNTER_GAME_VERSION, type CounterCommand, counterViewSchema } from "./messages.ts";

const state = document.querySelector("#state");
const add = document.querySelector<HTMLButtonElement>("#add");
const lose = document.querySelector<HTMLButtonElement>("#lose");
const again = document.querySelector<HTMLButtonElement>("#again");
if (state === null || add === null || lose === null || again === null) {
  throw new Error("The page is incomplete");
}

const setPlaying = (isPlaying: boolean): void => {
  add.disabled = !isPlaying;
  lose.disabled = !isPlaying;
};

const { play } = await connectToHost({
  trustedHostOrigins: import.meta.env.VITE_TRUSTED_HOST_ORIGINS.split(","),
  capabilities: ["play"],
});
if (play === undefined) throw new Error("The platform does not let this game play");

play.on("started", () => {
  setPlaying(true);
  again.disabled = true;
});
play.on("resumed", () => setPlaying(true));
play.on("paused", () => setPlaying(false));
play.on("state", ({ view }) => {
  state.textContent = `Count: ${counterViewSchema.parse(view).count}`;
});
play.on("ended", ({ outcome, score }) => {
  setPlaying(false);
  again.disabled = false;
  state.textContent = `Over: ${outcome} with ${score}`;
});

const send = (command: CounterCommand): void => {
  play.command(command).accepted.catch(() => {
    state.textContent = "The page refused the command";
  });
};
add.addEventListener("click", () => send({ kind: "add", amount: 10 }));
lose.addEventListener("click", () => send({ kind: "lose" }));
again.addEventListener("click", () => void play.ready(COUNTER_GAME_VERSION));

await play.ready(COUNTER_GAME_VERSION);
