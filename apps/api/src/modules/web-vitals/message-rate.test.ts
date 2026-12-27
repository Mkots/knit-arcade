import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMessageRate, type MessageRate } from "./message-rate.ts";

const sendMany = (rate: MessageRate, address: string, count: number): boolean[] =>
  Array.from({ length: count }, () => rate.accept(address));

describe("The rate of messages about visits", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("accepts 60 messages of an address in a minute, and more in the next one", () => {
    const rate = createMessageRate();
    expect(sendMany(rate, "192.0.2.1", 60)).not.toContain(false);
    expect(rate.accept("192.0.2.1")).toBe(false);
    expect(rate.accept("192.0.2.2")).toBe(true);
    vi.advanceTimersByTime(59_999);
    expect(rate.accept("192.0.2.1")).toBe(false);
    vi.advanceTimersByTime(1);
    expect(rate.accept("192.0.2.1")).toBe(true);
  });

  it("lets new addresses share one count when it knows 10 000 of them", () => {
    const rate = createMessageRate();
    for (let index = 0; index < 10_000; index += 1) rate.accept(`known-${index}`);
    expect(Array.from({ length: 61 }, (_, index) => rate.accept(`new-${index}`))).toEqual([
      ...Array.from({ length: 60 }, () => true),
      false,
    ]);
    expect(rate.accept("known-1")).toBe(true);
  });
});
