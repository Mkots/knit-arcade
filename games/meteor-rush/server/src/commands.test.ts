import { expect, it } from "vitest";

import meteorRush from "./index.ts";
import { runWith, SEED, watchSteps } from "./test-runs.ts";

const time = { elapsedMs: 5000 };

// [test:meteor-rush/fr-010#1]
it("lets a changed client neither move, score nor see what comes next", () => {
  const run = runWith({ step: 100, stars: 2 });
  const command = meteorRush.commandSchema.parse({
    kind: "target",
    x: 344,
    shipX: 344,
    lives: 99,
    score: 2400,
  });
  // Only the wish is taken, and the ship has not moved yet.
  expect(meteorRush.onCommand(run, command, time)).toEqual({ state: { ...run, target: 344 } });

  const names = new Set<string>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (typeof value === "object" && value !== null) {
      for (const [name, inner] of Object.entries(value)) {
        names.add(name);
        collect(inner);
      }
    }
  };
  for (const state of watchSteps(SEED, 700)) {
    const view = meteorRush.view(state);
    collect(view);
    const visible = [...state.meteors, ...state.fallingStars].length;
    expect(view.meteors.length + view.stars.length).toBe(visible);
  }
  expect([...names].toSorted().join(" ")).toBe(
    "collected hits id isProtected lives meteors reachable score ship stars step steps x y",
  );

  // After its end, nothing changes a run.
  for (const over of [runWith({ step: 2400 }), runWith({ step: 100, lives: 0 })]) {
    expect(meteorRush.onCommand(over, { kind: "stop" }, time)).toEqual({ rejected: "not_running" });
  }
});

// [test:meteor-rush/fr-010-malformed#1]
it("refuses a target that is no finite number, and an unknown kind", () => {
  for (const text of [
    '{"kind":"target","x":1e999}',
    '{"kind":"target","x":"left"}',
    '{"kind":"target","x":null}',
    '{"kind":"target"}',
    '{"kind":"collect"}',
    '{"x":100}',
    '"stop"',
    "null",
  ]) {
    expect(meteorRush.commandSchema.safeParse(JSON.parse(text)).success, text).toBe(false);
  }
  expect(meteorRush.commandSchema.safeParse({ kind: "stop" }).success).toBe(true);
  expect(meteorRush.commandSchema.safeParse({ kind: "target", x: -1e9 }).success).toBe(true);
});
