import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createCommandRate } from "./message-limits.ts";
import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// [test:game-server/fr-008#1]
it("refuses the 31st command within one second, and applies the 32nd a second later", async () => {
  const page = startPlayStandIn().openPage();
  page.hello();
  await pass();
  for (let seq = 1; seq <= 31; seq += 1) page.command(seq, { kind: "add", amount: 1 });
  await pass(999);
  expect(page.ofType("rejected")).toEqual([{ type: "rejected", seq: 31, reason: "rate_limited" }]);
  expect(page.ofType("state").at(-1)).toMatchObject({ ack: 30, view: { count: 30 } });
  await pass(1);
  page.command(32, { kind: "add", amount: 1 });
  await pass();
  expect(page.ofType("state").at(-1)).toMatchObject({ ack: 32, view: { count: 31 } });
});

it("allows 30 commands in any window of one second", () => {
  const rate = createCommandRate();
  const take = (count: number, at: number): number =>
    Array.from({ length: count }, () => rate.take(at)).filter(Boolean).length;
  expect(take(20, 900)).toBe(20);
  expect(take(20, 1100)).toBe(10);
  expect(take(20, 1899)).toBe(0);
  expect(take(30, 1900)).toBe(20);
});
