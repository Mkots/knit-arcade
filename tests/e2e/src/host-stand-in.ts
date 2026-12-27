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

export type Preferences = EventPayloads["preferences.changed"];
export type Mode = EventPayloads["play.started"]["mode"];
type Answer<M extends MethodName> = MethodResults[M] | { readonly refusal: ProtocolErrorCode };
export type Answers = {
  readonly [M in MethodName]?: (payload: unknown) => Answer<M> | Promise<Answer<M>>;
};

const EMPTY_PROGRESS: MethodResults["progress.list"] = { quests: [], achievements: [] };

export const PREFERENCES: Preferences = {
  locale: "en",
  theme: "light",
  sound: false,
  reducedMotion: false,
};

interface StandInOptions<View> {
  readonly title: string;
  readonly origin: string;
  readonly capabilities: readonly Capability[];
  readonly mode?: Mode;
  /** The platform says nothing with `null`. */
  readonly preferences?: Preferences | null;
  readonly answers?: Answers;
  /** What the page does when the game is ready for an attempt. */
  readonly onReady: (host: HostStandIn<View>) => Promise<void>;
  /** What happens after a command was accepted, if the test does not say it later. */
  readonly onCommand?: (command: unknown, host: HostStandIn<View>) => Promise<void>;
}

/** The page of the platform around a game, with written answers. */
export interface HostStandIn<View = unknown> {
  readonly game: FrameLocator;
  /** Everything that the game sent after the handshake, in this order. */
  readonly requests: readonly { readonly method: string; readonly payload: unknown }[];
  readonly commands: () => readonly unknown[];
  readonly emit: <E extends EventName>(name: E, payload: EventPayloads[E]) => Promise<void>;
  /** Shows this view as the answer to all commands so far. */
  readonly show: (view: View) => Promise<void>;
  readonly start: (view: View) => Promise<void>;
  readonly end: (
    outcome: EventPayloads["play.ended"]["outcome"],
    score: number | null,
  ) => Promise<void>;
}

/** A frame as large as the window, and two functions that connect it with the test. */
const describePage = ({
  title,
  origin,
}: Pick<StandInOptions<never>, "title" | "origin">): string => `<!doctype html>
<html lang="en">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>The page around the game</title>
    <style>body { margin: 0 } iframe { display: block; width: 100vw; height: 100dvh; border: 0 }</style>
  </head>
  <body>
    <script>
      window.addEventListener("message", ({ source, origin, data }) => {
        if (source === frames[0] && origin === "${origin}") tellTest(data);
      });
      const tellGame = (message) => frames[0].postMessage(message, "${origin}");
    </script>
    <iframe title="${title}" sandbox="allow-scripts allow-same-origin"
      src="${origin}/?${HOST_ORIGIN_PARAMETER}=${encodeURIComponent(WEB)}"></iframe>
  </body>
</html>`;

/** Opens a game inside of a page that this test controls. */
export async function openInHost<View>(
  page: Page,
  options: StandInOptions<View>,
): Promise<HostStandIn<View>> {
  const { mode = "demo", preferences = PREFERENCES, answers = {}, onReady, onCommand } = options;
  const requests: { method: string; payload: unknown }[] = [];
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

  const host: HostStandIn<View> = {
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
    show: (view) => {
      const lastSeq = host.commands().length;
      return send({
        kind: "event",
        name: "play.state",
        payload: EVENTS["play.state"].payload.parse({ lastSeq, view }),
      });
    },
    start: async (view) => {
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
        capabilities: options.capabilities,
      });
      if (preferences !== null) await host.emit("preferences.changed", preferences);
      return;
    }
    requests.push({ method, payload });
    if (!isMethodName(method)) throw new Error(`The game called ${method}`);
    METHODS[method].payload.parse(payload);
    await respond(id, await (answers[method] ?? defaults[method])(payload));
    if (method === "play.ready") await onReady(host);
    if (method === "play.command") await onCommand?.(host.commands().at(-1), host);
  });
  // The browser takes a page that a test answers for one of the internet, which may not open a frame of this machine.
  await page.context().grantPermissions(["local-network-access"]);
  await page.route(`${WEB}/around-the-game`, (route) =>
    route.fulfill({ contentType: "text/html", body: describePage(options) }),
  );
  await page.goto(`${WEB}/around-the-game`);
  return host;
}
