import { expect, it } from "vitest";

import { isFadedAt } from "./effects.ts";

it("lets a protected ship blink at most 3 times in each second", () => {
  const states = Array.from({ length: 1000 }, (_, now) => isFadedAt(now));
  const flashes = states.filter((isFaded, now) => isFaded && states[now - 1] === false);
  expect(flashes.length).toBeGreaterThan(0);
  expect(flashes.length).toBeLessThanOrEqual(3);
});
