import {
  type EventName,
  type EventPayloads,
  EVENTS,
  isMethodName,
  type MethodName,
  type MethodPayloads,
  type MethodResults,
  METHODS,
  requestSchema,
} from "@knit-arcade/game-protocol";
import {
  type MeteorCommand,
  meteorCommandSchema,
  type MeteorView,
} from "@knit-arcade/meteor-rush-server/messages";
import { expect, type FrameLocator, type Page } from "@playwright/test";
import { z } from "zod";

import { METEOR_RUSH, WEB } from "../addresses.ts";

type Preferences = EventPayloads["preferences.changed"];
type PurchaseResult = MethodResults["purchase.request"];
type Mode = EventPayloads["play.started"]["mode"];

interface Request {
  readonly method: string;
  readonly payload: unknown;
}

interface StandInOptions {
  readonly mode?: Mode;
  readonly preferences?: Partial<Preferences>;
  /** Without it, the arcade never answers. */
  readonly buy?: (kind: string) => PurchaseResult | Promise<PurchaseResult>;
  /** Whether the first state follows after `play.ready`. */
  readonly startsAtOnce?: boolean;
}

export interface StandIn {
  /** What is inside of the frame. */
  readonly game: FrameLocator;
  readonly requests: readonly Request[];
  readonly count: (method: MethodName) => number;
  /** Everything that the game wanted from the rules. */
  readonly commands: () => MeteorCommand[];
  readonly send: <E extends EventName>(event: E, payload: EventPayloads[E]) => Promise<void>;
  /** Sends a state with this view. */
  readonly show: (view: Partial<MeteorView>) => Promise<void>;
  readonly prefer: (preferences: Partial<Preferences>) => Promise<void>;
}

const ENVELOPE = { protocol: "knit-arcade", version: 1 };
const handshakeSchema = z.object({ requestedCapabilities: z.array(z.string()) });
const commandPayloadSchema = z.object({ command: meteorCommandSchema });

const ADDRESS = `${WEB}/stand-in-for-the-arcade`;
const DEFAULT_PREFERENCES: Preferences = {
  locale: "en",
  theme: "dark",
  sound: false,
  reducedMotion: false,
};

/** Only passes messages on, from and to the test. */
const PAGE = `<!doctype html>
<html lang="en">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Stand-in</title>
  <style>html, body { height: 100%; margin: 0 } iframe { display: block; width: 100%; height: 100%; border: 0 }</style>
  <iframe title="Meteor Rush" sandbox="allow-scripts allow-same-origin"
    src="${METEOR_RUSH}/?knit-host=${encodeURIComponent(WEB)}"></iframe>
  <script>
    const frame = document.querySelector("iframe");
    const send = (message) => frame.contentWindow.postMessage(message, "${METEOR_RUSH}");
    window.addEventListener("message", async ({ data, origin, source }) => {
      if (origin !== "${METEOR_RUSH}" || source !== frame.contentWindow) return;
      const answer = await window.receive(data);
      if (answer !== null) send(answer);
      await window.answered(data.method);
    });
    window.sendToGame = send;
  </script>
</html>`;

export const RUNNING: MeteorView = {
  step: 0,
  steps: 2400,
  lives: 3,
  score: 0,
  reachable: 2400,
  isProtected: false,
  ship: { x: 180 },
  meteors: [],
  stars: [],
  hits: 0,
  collected: 0,
};

/**
 * Opens the game in a frame of a page that takes the place of the arcade. The test decides when something happens and sends
 * written views, so no rules run. Every message is checked against the protocol.
 */
export async function openInStandIn(page: Page, options: StandInOptions = {}): Promise<StandIn> {
  const { mode = "demo", startsAtOnce = true, buy } = options;
  const requests: Request[] = [];
  let preferences = { ...DEFAULT_PREFERENCES, ...options.preferences };

  const post = async (message: Record<string, unknown>): Promise<void> => {
    await page.evaluate(
      `window.sendToGame(${JSON.stringify({ ...ENVELOPE, id: crypto.randomUUID(), ...message })})`,
    );
  };
  const send: StandIn["send"] = (event, payload) =>
    post({ kind: "event", name: event, payload: EVENTS[event].payload.parse(payload) });
  const show: StandIn["show"] = (view) =>
    send("play.state", { lastSeq: 0, view: { ...RUNNING, ...view } });

  const answer = async (method: MethodName, payload: unknown): Promise<unknown> => {
    if (method !== "purchase.request") return {};
    const { kind }: MethodPayloads["purchase.request"] = METHODS[method].payload.parse(payload);
    return (await buy?.(kind)) ?? new Promise(() => {});
  };

  // A page that a test makes up has no address in the network, so the browser takes it for a public one.
  await page.context().grantPermissions(["local-network-access"], { origin: WEB });
  await page.route(ADDRESS, (route) => route.fulfill({ contentType: "text/html", body: PAGE }));
  await page.exposeFunction("receive", async (data: unknown) => {
    const { id, method, payload } = requestSchema.parse(data);
    const respond = (result: unknown) => ({
      ...ENVELOPE,
      kind: "response",
      id: crypto.randomUUID(),
      correlationId: id,
      ok: true,
      result,
    });
    if (method === "handshake") {
      const { requestedCapabilities: capabilities } = handshakeSchema.parse(payload);
      return respond({ version: 1, sessionId: "stand-in", capabilities });
    }
    if (!isMethodName(method)) throw new Error(`The game asks for ${method}`);
    requests.push({ method, payload: METHODS[method].payload.parse(payload) });
    return respond(await answer(method, payload));
  });
  // Runs after the game got the answer.
  await page.exposeFunction("answered", async (method: string) => {
    if (method === "handshake") await send("preferences.changed", preferences);
    if (method !== "play.ready") return;
    await send("play.started", { mode, resumed: false, remainingMs: 870_000 });
    if (startsAtOnce) await show({});
  });
  await page.goto(ADDRESS);

  const count: StandIn["count"] = (method) =>
    requests.filter((request) => request.method === method).length;
  await expect.poll(() => count("play.ready"), { timeout: 15_000 }).toBe(1);
  return {
    game: page.frameLocator("iframe"),
    requests,
    count,
    send,
    show,
    commands: () =>
      requests
        .filter(({ method }) => method === "play.command")
        .map(({ payload }) => commandPayloadSchema.parse(payload).command),
    prefer: async (changes) => {
      preferences = { ...preferences, ...changes };
      await send("preferences.changed", preferences);
    },
  };
}
