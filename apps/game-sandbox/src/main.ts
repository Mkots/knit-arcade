import { connectToHost, GameSdkError } from "@knit-arcade/game-sdk";

import { startErrorReports } from "./error-reports.ts";
import { showFunctions } from "./functions.ts";

// A stand-in for a game. It shows the state of the connection and can use every function that the platform grants it.
const state = document.querySelector<HTMLElement>("#state");
const pingButton = document.querySelector<HTMLButtonElement>("#ping");
const functions = document.querySelector<HTMLElement>("#functions");
if (state === null || pingButton === null || functions === null) {
  throw new Error("The page is incomplete");
}

const show = (text: string): void => {
  state.textContent = text;
  // The frame disappears right after the end, so the log is where its last state can be seen.
  console.info(text);
};

void startErrorReports();

const describe = (error: unknown): string =>
  error instanceof GameSdkError ? error.code : "unexpected error";

try {
  const connection = await connectToHost({
    trustedHostOrigins: import.meta.env.VITE_TRUSTED_HOST_ORIGINS.split(","),
    capabilities: ["diagnostics", "play", "purchases", "storage", "progress", "preferences"],
  });
  show(`Connected with version ${connection.version}`);
  connection.onSessionEnded((reason) => show(`Session ended: ${reason}`));
  showFunctions(connection, functions);
  pingButton.disabled = false;
  pingButton.addEventListener("click", () => {
    connection.ping().then(
      () => show("The platform answered"),
      (error: unknown) => show(`Ping failed: ${describe(error)}`),
    );
  });
} catch (error) {
  show(`Not connected: ${describe(error)}`);
}
