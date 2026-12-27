import { expect, test } from "@playwright/test";
import { z } from "zod";

import { SANDBOX, WEB } from "./addresses.ts";
import { gameIn } from "./play-stand-ins.ts";
import { PLAYABLE } from "./registry.ts";

const SECONDS = 60;
const COMMANDS = 10 * SECONDS;
const STATES = 20 * SECONDS;

/**
 * Takes the place of the connection inside of the page, so that only the way through the page is measured. It sends 20 states
 * in a second, and keeps how long each command was on its way.
 */
const SOCKET = `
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
        if (serverSeq > ${STATES + 1}) return clearInterval(this.states);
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

// [test:game-integration/sc-001#1]
test("Messages are passed on within 50 milliseconds", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript({ content: SOCKET });
  await page.goto(`/play/${PLAYABLE}`);
  const ready = gameIn(page).getByRole("button", { name: "Be ready" });
  await expect(ready).toBeVisible();
  const game = page.frames().find((frame) => frame.url().startsWith(SANDBOX));
  if (game === undefined) throw new Error("There is no frame of the sandbox");

  const played = game.evaluate(
    async ([platform, commands, states]) => {
      const delays: number[] = [];
      const done = Promise.withResolvers<void>();
      window.addEventListener("message", ({ data }) => {
        const arrivedAt = performance.timeOrigin + performance.now();
        const sentAt = data.name === "play.state" ? data.payload.view.sentAt : 0;
        if (sentAt > 0) delays.push(arrivedAt - sentAt);
        if (delays.length === states) done.resolve();
      });
      let seq = 0;
      const sending = setInterval(() => {
        seq += 1;
        const sentAt = performance.timeOrigin + performance.now();
        const payload = { seq, command: { sentAt } };
        const message = { protocol: "knit-arcade", version: 1, kind: "request", id: `c${seq}` };
        window.parent.postMessage({ ...message, method: "play.command", payload }, platform);
        if (seq === commands) clearInterval(sending);
      }, 100);
      await done.promise;
      return delays;
    },
    // The first command waits 100 milliseconds, and until then the session runs.
    [WEB, COMMANDS, STATES] as const,
  );
  await ready.click();
  const stateDelays = await played;
  await expect.poll(() => page.evaluate("window.commandDelays.length")).toBe(COMMANDS);
  const commandDelays = z.array(z.number()).parse(await page.evaluate("window.commandDelays"));

  expect(stateDelays).toHaveLength(STATES);
  expect(readShare([...commandDelays, ...stateDelays])).toBeGreaterThanOrEqual(0.95);
});
