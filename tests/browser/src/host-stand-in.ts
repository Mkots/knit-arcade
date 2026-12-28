import {
  type Capability,
  type EventName,
  type EventPayloads,
  EVENTS,
  HANDSHAKE_VERSION,
  HOST_ORIGIN_PARAMETER,
  isMethodName,
  type MethodName,
  type MethodResults,
  METHODS,
  PROTOCOL,
  type ProtocolErrorCode,
  requestSchema,
} from "@knit-arcade/game-protocol";
import type { FrameLocator, Page } from "@playwright/test";

import { WEB } from "./addresses.ts";

type Preferences = EventPayloads["preferences.changed"];
type Mode = EventPayloads["play.started"]["mode"];
type Answer<M extends MethodName> = MethodResults[M] | { readonly refusal: ProtocolErrorCode };
type Answers = {
  readonly [M in MethodName]?: (payload: unknown) => Answer<M> | Promise<Answer<M>>;
};

const EMPTY_PROGRESS: MethodResults["progress.list"] = { quests: [], achievements: [] };

export const PREFERENCES: Preferences = {
  locale: "en",
  theme: "light",
  sound: false,
  reducedMotion: false,
};

/** The game in the frame, and what its first state shows. */
interface GameOptions<View> {
  readonly address: string;
  readonly title: string;
  readonly capabilities: readonly Capability[];
  readonly firstView: View;
  /** The game has a start screen, and is only ready for an attempt when the player leaves it. */
  readonly hasStartScreen?: boolean;
}

export interface StandInOptions<View> {
  readonly mode?: Mode;
  /** The platform says nothing with `null`. */
  readonly preferences?: Preferences | null;
  readonly answers?: Answers;
  /** What the page does when the game is ready for an attempt. By default, a new one starts. */
  readonly onReady?: (host: GameHost<View>) => Promise<void>;
  /** What happens after a command was accepted, if the test does not say it later. */
  readonly onCommand?: (command: unknown, host: GameHost<View>) => Promise<void>;
}

/** The page of the platform around the game, with written answers. */
export interface GameHost<View> {
  readonly game: FrameLocator;
  /** Everything that the game sent after the handshake, in this order. */
  readonly requests: readonly { readonly method: string; readonly payload: unknown }[];
  /** What the game wanted from the rules. */
  readonly commands: () => readonly unknown[];
  readonly emit: <E extends EventName>(name: E, payload: EventPayloads[E]) => Promise<void>;
  readonly show: (view: View) => Promise<void>;
  readonly start: (view?: View) => Promise<void>;
  readonly end: (
    outcome: EventPayloads["play.ended"]["outcome"],
    score: number | null,
    performance?: number | null,
  ) => Promise<void>;
}

/** A frame as large as the window, and two functions that connect it with the test. */
const writePage = ({
  address,
  title,
}: Pick<GameOptions<unknown>, "address" | "title">) => `<!doctype html>
<html lang="en">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>The page around the game</title>
    <style>body { margin: 0 } iframe { display: block; width: 100vw; height: 100dvh; border: 0 }</style>
  </head>
  <body>
    <script>
      window.addEventListener("message", ({ source, origin, data }) => {
        if (source === frames[0] && origin === "${address}") tellTest(data);
      });
      const tellGame = (message) => frames[0].postMessage(message, "${address}");
    </script>
    <iframe title="${title}" sandbox="allow-scripts allow-same-origin"
      src="${address}/?${HOST_ORIGIN_PARAMETER}=${encodeURIComponent(WEB)}"></iframe>
  </body>
</html>`;

/** Opens the game inside of a page that this test controls, and waits until it is ready, except behind a start screen. The rules are not played here, so every view is a written one. */
export async function openGame<View extends object>(
  page: Page,
  game: GameOptions<View>,
  options: StandInOptions<View> = {},
): Promise<GameHost<View>> {
  const { mode = "demo", preferences = PREFERENCES, answers = {}, onReady, onCommand } = options;
  const requests: { method: string; payload: unknown }[] = [];
  const prepared = Promise.withResolvers<undefined>();
  let lastMessage = 0;

  const send = (message: object): Promise<void> => {
    lastMessage += 1;
    const complete = { protocol: PROTOCOL, version: HANDSHAKE_VERSION, id: `host-${lastMessage}` };
    return page.evaluate(`tellGame(${JSON.stringify({ ...complete, ...message })})`);
  };
  const respond = (correlationId: string, answer: object): Promise<void> => {
    const { refusal } = answer as { refusal?: string };
    const content =
      refusal === undefined
        ? { ok: true, result: answer }
        : { ok: false, error: { code: refusal, message: "Refused by the test" } };
    return send({ kind: "response", correlationId, ...content });
  };

  const defaults: Required<Answers> = {
    "diagnostics.ping": () => ({}),
    "play.ready": () => ({}),
    "play.command": () => ({}),
    "play.exit": () => ({}),
    "purchase.request": () => ({ status: "declined", reason: "unavailable" }),
    "storage.load": () => ({ refusal: "unavailable" }),
    "storage.save": () => ({ refusal: "unavailable" }),
    "progress.list": () => EMPTY_PROGRESS,
  };

  const host: GameHost<View> = {
    game: page.frameLocator("iframe"),
    requests,
    commands: () =>
      requests.flatMap(({ method, payload }) => {
        if (method !== "play.command") return [];
        const { command } = METHODS[method].payload.parse(payload);
        return [command];
      }),
    emit: (name, payload) =>
      send({ kind: "event", name, payload: EVENTS[name].payload.parse(payload) }),
    show: (view) => host.emit("play.state", { lastSeq: host.commands().length, view }),
    start: async (view = game.firstView) => {
      await host.emit("play.started", { mode, resumed: false, remainingMs: 870_000 });
      await host.show(view);
    },
    end: (outcome, score, performance = score) =>
      host.emit("play.ended", { outcome, score, performance }),
  };

  await page.exposeFunction("tellTest", async (data: unknown) => {
    const { id, method, payload } = requestSchema.parse(data);
    if (method === "handshake") {
      await respond(id, {
        version: HANDSHAKE_VERSION,
        sessionId: "session-of-the-test",
        capabilities: game.capabilities,
      });
      if (preferences !== null) await host.emit("preferences.changed", preferences);
      return;
    }
    requests.push({ method, payload });
    if (!isMethodName(method)) throw new Error(`The game called ${method}`);
    METHODS[method].payload.parse(payload);
    await respond(id, await (answers[method] ?? defaults[method])(payload));
    if (method === "play.command") await onCommand?.(host.commands().at(-1), host);
    if (method !== "play.ready") return;
    await (onReady?.(host) ?? host.start());
    prepared.resolve(undefined);
  });
  // The browser takes a page that a test answers for one of the internet, which may not open a frame of this machine.
  await page.context().grantPermissions(["local-network-access"]);
  await page.route(`${WEB}/around-the-game`, (route) =>
    route.fulfill({ contentType: "text/html", body: writePage(game) }),
  );
  await page.goto(`${WEB}/around-the-game`);
  if (game.hasStartScreen !== true) await prepared.promise;
  return host;
}
