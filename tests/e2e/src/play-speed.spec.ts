import { SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import { PLAYABLE } from "@knit-arcade/browser/registry";
import { expect, type Page, test } from "@playwright/test";
import { z } from "zod";

import { gameIn } from "./play-stand-ins.ts";

const COMMANDS_IN_A_SECOND = 10;
const STATES_IN_A_SECOND = 20;

/**
 * Takes the place of the connection inside of the page, so that only the way through the page is measured. It sends 20 states
 * in a second, and keeps how long each command was on its way.
 */
const createSocket = (states: number): string => `
  window.commandDelays = [];
  const now = () => performance.timeOrigin + performance.now();
  window.WebSocket = class extends EventTarget {
    constructor() {
      super();
      setTimeout(() => this.dispatchEvent(new Event("open")));
    }
    tell(message) {
      this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
    }
    send(text) {
      const arrivedAt = now();
      const message = JSON.parse(text);
      if (message.type === "command") window.commandDelays.push(arrivedAt - message.body.sentAt);
      if (message.type === "ping") this.tell({ type: "pong" });
      if (message.type !== "hello") return;
      const times = { sessionLeftMs: 870000, interruptionLeftMs: 60000 };
      const view = { sentAt: 0 };
      this.tell({ type: "welcome", mode: "demo", resumed: false, phase: "running", ack: 0, serverSeq: 1, view, ...times });
      let serverSeq = 1;
      this.states = setInterval(() => {
        serverSeq += 1;
        if (serverSeq > ${states + 1}) return clearInterval(this.states);
        this.tell({ type: "state", serverSeq, ack: 0, view: { sentAt: now() } });
      }, 50);
    }
    close() {
      clearInterval(this.states);
    }
  };
`;

/** The share of messages that arrived in time. */
function readShare(delays: readonly number[]): number {
  return delays.filter((delay) => delay <= 50).length / delays.length;
}

async function expectSpeed(page: Page, seconds: number): Promise<void> {
  const commands = COMMANDS_IN_A_SECOND * seconds;
  const states = STATES_IN_A_SECOND * seconds;
  await page.addInitScript({ content: createSocket(states) });
  await page.goto(`/play/${PLAYABLE}`);
  const ready = gameIn(page).getByRole("button", { name: "Be ready" });
  await expect(ready).toBeVisible();
  const game = page.frames().find((frame) => frame.url().startsWith(SANDBOX));
  if (game === undefined) throw new Error("There is no frame of the sandbox");

  const played = game.evaluate(
    async ([platform, sent, received]) => {
      const delays: number[] = [];
      const done = Promise.withResolvers<void>();
      window.addEventListener("message", ({ data }) => {
        const arrivedAt = performance.timeOrigin + performance.now();
        const sentAt = data.name === "play.state" ? data.payload.view.sentAt : 0;
        if (sentAt > 0) delays.push(arrivedAt - sentAt);
        if (delays.length === received) done.resolve();
      });
      let seq = 0;
      const sending = setInterval(() => {
        seq += 1;
        const sentAt = performance.timeOrigin + performance.now();
        const payload = { seq, command: { sentAt } };
        const message = { protocol: "knit-arcade", version: 1, kind: "request", id: `c${seq}` };
        window.parent.postMessage({ ...message, method: "play.command", payload }, platform);
        if (seq === sent) clearInterval(sending);
      }, 100);
      await done.promise;
      return delays;
    },
    // The first command waits 100 milliseconds, and until then the session runs.
    [WEB, commands, states] as const,
  );
  await ready.click();
  const stateDelays = await played;
  await expect.poll(() => page.evaluate("window.commandDelays.length")).toBe(commands);
  const commandDelays = z.array(z.number()).parse(await page.evaluate("window.commandDelays"));

  expect(stateDelays).toHaveLength(states);
  expect(readShare([...commandDelays, ...stateDelays])).toBeGreaterThanOrEqual(0.95);
}

// [test:game-integration/sc-001#2]
test("Messages are passed on within 50 milliseconds", { tag: "@desktop" }, async ({ page }) => {
  await expectSpeed(page, 10);
});

test("and also during a whole minute", { tag: "@manual" }, async ({ page }) => {
  test.setTimeout(120_000);
  await expectSpeed(page, 60);
});
