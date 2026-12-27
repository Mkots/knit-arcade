import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { startCountdown } from "./countdown.ts";

/** The device is two hours behind the backend, and nothing depends on it. */
const DEVICE = Date.parse("2027-01-14T21:57:30.000Z");
const DAY = { endsAt: "2027-01-15T00:00:00.000Z", serverTime: "2027-01-14T23:57:30.000Z" };

const onChange = vi.fn<(seconds: number) => void>();
const onEnd = vi.fn<() => void>();

beforeEach(() => {
  vi.useFakeTimers({ now: DEVICE });
});
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

const start = (arrivedAt = Date.now()) => startCountdown({ ...DAY, arrivedAt, onChange, onEnd });

it("counts the minutes until the day of the backend ends, and then says so once", () => {
  start();
  expect(onChange.mock.calls).toEqual([[150]]);
  vi.advanceTimersByTime(30_000);
  expect(onChange.mock.calls).toEqual([[150], [120]]);
  vi.advanceTimersByTime(119_999);
  expect(onChange).toHaveBeenLastCalledWith(60);
  expect(onEnd).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(onChange).toHaveBeenLastCalledWith(0);
  vi.advanceTimersByTime(600_000);
  expect(onEnd).toHaveBeenCalledOnce();
});

it("knows how old the answer is", () => {
  start(DEVICE - 100_000);
  expect(onChange).toHaveBeenCalledWith(50);
});

it("ends at once if the device slept over the end", () => {
  start();
  vi.setSystemTime(DEVICE + 3_600_000);
  vi.advanceTimersByTime(30_000);
  expect(onEnd).toHaveBeenCalledOnce();
});

it("says nothing after it was stopped", () => {
  start()();
  vi.advanceTimersByTime(600_000);
  expect(onChange).toHaveBeenCalledOnce();
  expect(onEnd).not.toHaveBeenCalled();
});
