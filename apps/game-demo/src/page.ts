import { openGame, openWebSocket, type PlayState } from "@knit-arcade/game-host";

// A page for the developer of a game. It has no services of the platform, so there are only demos.
const {
  VITE_GAME_ID: id,
  VITE_GAME_URL: entryUrl,
  VITE_GAME_SERVER_URL: gameServerUrl,
} = import.meta.env;

const state = document.querySelector<HTMLElement>("#state");
const container = document.querySelector<HTMLElement>("#game");
const again = document.querySelector<HTMLButtonElement>("#again");
const leave = document.querySelector<HTMLButtonElement>("#leave");
if (state === null || container === null || again === null || leave === null) {
  throw new Error("The page is incomplete");
}

const show = (text: string): void => {
  state.textContent = text;
};

const game = openGame({
  manifest: {
    id,
    title: id,
    entryUrl,
    protocolVersions: [1],
    capabilities: ["diagnostics", "play", "purchases", "storage", "progress", "preferences"],
  },
  trustedOrigins: [new URL(entryUrl).origin],
  container,
  play: {
    openSocket: openWebSocket(gameServerUrl),
    onPlayChange: (play) => {
      again.disabled = play.status !== "ended" && play.status !== "idle";
      show(describe(play));
    },
  },
  onStateChange: (connection) => {
    if (connection.status === "failed") show(`The game failed: ${connection.reason}`);
    if (connection.status === "closed") {
      again.disabled = true;
      leave.disabled = true;
      show("The game is closed. Load the page again to play.");
    }
  },
});
again.addEventListener("click", () => game.start());
leave.addEventListener("click", () => void game.leave());

function describe(play: PlayState): string {
  switch (play.status) {
    case "ended":
      return play.result === undefined
        ? "Ended"
        : `Ended: ${play.result.outcome}, score ${play.result.score}, performance ${play.result.performance}`;
    case "idle":
      return `Not started: ${play.reason}`;
    case "closed":
      return `Closed: ${play.reason}`;
    case "active":
      return "Playing a demo";
    case "preparing":
    case "starting":
    case "paused":
    case "offered":
      return play.status;
  }
}
