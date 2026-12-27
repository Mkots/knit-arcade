import type { GameModule } from "@knit-arcade/game-module";
import { expect, it } from "vitest";
import { z } from "zod";

import { systemClock } from "./clock.ts";
import type { FromWorker } from "./worker-messages.ts";
import { createWorkerRuntime } from "./worker-runtime.ts";

type View = { readonly text: string };

/** A module whose view a command replaces. */
const mirror: GameModule<View, View, View> = {
  contract: 1,
  gameId: "mirror",
  version: "1.0.0",
  commandSchema: z.object({ text: z.string() }),
  viewSchema: z.object({ text: z.string() }),
  create: ({ seed }) => ({ text: "", seed }) as View,
  onCommand: (state, { text }) => {
    if (text === "refuse") return { rejected: "Not like this!" };
    if (text === "fail") throw new Error("A secret of the player");
    return { state: text === state.text ? state : { ...state, text } };
  },
  status: () => ({ kind: "running" }),
  view: (state) => state,
  result: () => ({ score: 0, performance: 0, metrics: {} }),
  continue: (state) => state,
};

function start() {
  const sent: FromWorker[] = [];
  const handle = createWorkerRuntime({
    module: mirror,
    clock: systemClock,
    send: (message) => sent.push(message),
  });
  handle({ type: "create", session: "one", seed: "0123456789abcdef0123456789abcdef" });
  return {
    sent,
    handle,
    say: (seq: number, text: string) =>
      handle({ type: "command", session: "one", seq, body: { text } }),
  };
}

it("sends only what the schema of the view knows", () => {
  expect(start().sent).toEqual([{ type: "created", session: "one", view: '{"text":""}' }]);
});

it("sends no view if nothing changed", () => {
  const { say, sent } = start();
  say(1, "a");
  say(2, "a");
  expect(sent.slice(1)).toEqual([
    { type: "applied", session: "one", seq: 1, view: '{"text":"a"}' },
    { type: "applied", session: "one", seq: 2 },
  ]);
});

it.each([
  ["a view above 32 KB", "x".repeat(32_768)],
  ["a reason that is no code", "refuse"],
  ["an error", "fail"],
])("fails the session after %s, without a word of the player in the problem", (_, text) => {
  const { say, sent, handle } = start();
  say(1, text);
  expect(sent.slice(1)).toMatchObject([{ type: "session_failed", session: "one" }]);
  expect(JSON.stringify(sent.at(-1))).not.toMatch(/secret|xxx|Not like/);
  // The game is gone, and the worker goes on.
  say(2, "a");
  handle({ type: "alive?" });
  expect(sent.slice(2)).toEqual([{ type: "alive" }]);
});
