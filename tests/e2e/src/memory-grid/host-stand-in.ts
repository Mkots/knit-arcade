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
import type { MemoryGridView } from "@knit-arcade/memory-grid-server/messages";
import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

import { MEMORY_GRID, WEB } from "../addresses.ts";
import { START } from "./views.ts";

const CAPABILITIES: readonly Capability[] = ["play", "purchases", "progress", "preferences"];

type Preferences = EventPayloads["preferences.changed"];
type Mode = EventPayloads["play.started"]["mode"];
type Answer<M extends MethodName> = MethodResults[M] | { readonly refusal: ProtocolErrorCode };
type Answers = { readonly [M in MethodName]?: () => Answer<M> | Promise<Answer<M>> };

const EMPTY_PROGRESS: MethodResults["progress.list"] = { quests: [], achievements: [] };

export const PREFERENCES: Preferences = {
  locale: "en",
  theme: "light",
  sound: false,
  reducedMotion: false,
};

interface StandInOptions {
  readonly mode?: Mode;
  readonly preferences?: Preferences;
  readonly answers?: Answers;
  /** What the page does when the game is ready for an attempt. By default, a new one starts. */
  readonly onReady?: (host: HostStandIn) => Promise<void>;
}

/** The page of the platform around the game, with written answers. */
export interface HostStandIn {
  readonly game: FrameLocator;
  /** Everything that the game sent after the handshake, in this order. */
  readonly requests: readonly { readonly method: string; readonly payload: unknown }[];
  /** The numbers of the cards that the game asked to open. */
  readonly selections: () => readonly unknown[];
  readonly emit: <E extends EventName>(name: E, payload: EventPayloads[E]) => Promise<void>;
  readonly show: (view: MemoryGridView) => Promise<void>;
  readonly start: (view?: MemoryGridView) => Promise<void>;
  readonly end: (
    outcome: EventPayloads["play.ended"]["outcome"],
    score: number | null,
  ) => Promise<void>;
}

/** A frame as large as the window, and two functions that connect it with the test. */
const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>The page around the game</title>
    <style>body { margin: 0 } iframe { display: block; width: 100vw; height: 100dvh; border: 0 }</style>
  </head>
  <body>
    <script>
      window.addEventListener("message", ({ source, origin, data }) => {
        if (source === frames[0] && origin === "${MEMORY_GRID}") tellTest(data);
      });
      const tellGame = (message) => frames[0].postMessage(message, "${MEMORY_GRID}");
    </script>
    <iframe title="Memory Grid" sandbox="allow-scripts allow-same-origin"
      src="${MEMORY_GRID}/?${HOST_ORIGIN_PARAMETER}=${encodeURIComponent(WEB)}"></iframe>
  </body>
</html>`;

/** Opens the game inside of a page that this test controls, and waits until it is ready. The rules are not played here, so every view is a written one. */
export async function openInStandIn(
  page: Page,
  { mode = "demo", preferences = PREFERENCES, answers = {}, onReady }: StandInOptions = {},
): Promise<HostStandIn> {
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

  const host: HostStandIn = {
    game: page.frameLocator("iframe"),
    requests,
    selections: () =>
      requests.flatMap(({ method, payload }) => {
        if (method !== "play.command") return [];
        const { command } = METHODS[method].payload.parse(payload);
        return [command];
      }),
    emit: (name, payload) =>
      send({ kind: "event", name, payload: EVENTS[name].payload.parse(payload) }),
    show: (view) => host.emit("play.state", { lastSeq: host.selections().length, view }),
    start: async (view = START) => {
      await host.emit("play.started", { mode, resumed: false, remainingMs: 870_000 });
      await host.show(view);
    },
    end: (outcome, score) => host.emit("play.ended", { outcome, score, performance: score }),
  };

  await page.exposeFunction("tellTest", async (data: unknown) => {
    const { id, method, payload } = requestSchema.parse(data);
    if (method === "handshake") {
      await respond(id, {
        version: HANDSHAKE_VERSION,
        sessionId: "session-of-the-test",
        capabilities: CAPABILITIES,
      });
      return host.emit("preferences.changed", preferences);
    }
    requests.push({ method, payload });
    if (!isMethodName(method)) throw new Error(`The game called ${method}`);
    METHODS[method].payload.parse(payload);
    await respond(id, await (answers[method] ?? defaults[method])());
    if (method !== "play.ready") return;
    await (onReady?.(host) ?? host.start());
    prepared.resolve(undefined);
  });
  // The browser takes a page that a test answers for one of the internet, which may not open a frame of this machine.
  await page.context().grantPermissions(["local-network-access"]);
  await page.route(`${WEB}/around-the-game`, (route) =>
    route.fulfill({ contentType: "text/html", body: PAGE }),
  );
  await page.goto(`${WEB}/around-the-game`);
  await prepared.promise;
  return host;
}

/** The card with this number from 1 to 16. */
export function cardOf(game: FrameLocator, number: number): Locator {
  return game
    .getByRole("gridcell")
    .nth(number - 1)
    .getByRole("button");
}

export async function expectBoard(game: FrameLocator): Promise<void> {
  await expect(game.getByRole("grid", { name: "Cards" })).toBeVisible();
}

export const announcement = (game: FrameLocator): Locator => game.locator("output");
