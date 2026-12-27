import type { GameConnection } from "@knit-arcade/game-sdk";

/** The page of the platform hands it to the Game Server, which compares it with the version of the rules. */
const VERSION = "1.0.0";

type Use = () => Promise<unknown>;

/** A button and an output for every function that was granted, and an output for every event. */
export function showFunctions(connection: GameConnection, container: HTMLElement): void {
  const { play, purchases, storage, progress, preferences } = connection;
  const group = createGroups(container);

  if (play !== undefined) {
    const { button, output } = group("Play");
    button("Be ready", () => play.ready(VERSION));
    button("Send a command", async () => {
      const { seq, accepted } = play.command({ move: "left" });
      await accepted;
      return `accepted ${seq}`;
    });
    button("Leave the session", () => play.exit());
    const session = output("Session");
    play.on("started", session);
    play.on("resumed", () => session("resumed"));
    play.on("paused", session);
    play.on("continue_offered", session);
    play.on("ended", session);
    play.on("state", output("State"));
    play.on("command_handled", output("Handled"));
  }

  if (purchases !== undefined) {
    const { button } = group("Purchases");
    button("Buy a continue", () => purchases.request("continue"));
    button("Buy an extra attempt", () => purchases.request("extra_attempt"));
  }

  if (storage !== undefined) {
    const { button } = group("Storage");
    let revision = 0;
    let runs = 0;
    button("Load", async () => {
      const saved = await storage.load();
      ({ revision } = saved);
      return saved;
    });
    button("Save", async () => {
      runs += 1;
      const document = { runs };
      const result = await storage.save({ document, formatVersion: 1, expectedRevision: revision });
      ({ revision } = result.saved ? result : result.current);
      return result;
    });
  }

  if (progress !== undefined) {
    const { button, output } = group("Progress");
    button("List the progress", () => progress.list());
    progress.onUpdated(output("Updated progress"));
  }

  if (preferences !== undefined) {
    const { output } = group("Preferences");
    preferences.onChanged(output("Preferences of the visitor"));
  }
}

function createGroups(container: HTMLElement) {
  return (title: string) => {
    const section = document.createElement("section");
    const heading = document.createElement("h2");
    heading.textContent = title;
    section.append(heading);
    container.append(section);

    /** Shows the last value under this name. */
    const output = (name: string): ((value: unknown) => void) => {
      const element = document.createElement("output");
      element.setAttribute("aria-label", name);
      section.append(element);
      return (value) => {
        element.textContent = typeof value === "string" ? value : JSON.stringify(value);
        console.info(`${name}: ${element.textContent}`);
      };
    };

    const button = (name: string, use: Use): void => {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = name;
      section.append(element);
      const show = output(`Answer to ${name}`);
      element.addEventListener("click", () => {
        use().then(
          (answer) => show(answer ?? "done"),
          (error: unknown) => show(`refused: ${describe(error)}`),
        );
      });
    };
    return { button, output };
  };
}

function describe(error: unknown): string {
  return error instanceof Error && "code" in error ? String(error.code) : "unexpected error";
}
