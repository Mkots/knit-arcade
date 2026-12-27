import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPublicCopy } from "./public-copy.server.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

let now: number;
const read = vi.fn<(address: string) => Promise<string | undefined>>();
const onOutdated = vi.fn<(ageSeconds: number) => void>();
let ask: ReturnType<typeof createPublicCopy<string>>;

beforeEach(() => {
  now = 0;
  read.mockReset();
  onOutdated.mockReset();
  ask = createPublicCopy({ read, now: () => now, onOutdated });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const answer = (value: string | undefined) => read.mockResolvedValueOnce(value);
const fail = () => read.mockRejectedValueOnce(new Error("No answer"));

describe("The copy of a public answer", () => {
  it("is used for 30 seconds without asking again", async () => {
    answer("first");
    expect(await ask("/games")).toEqual({ status: "current", value: "first" });
    now = 30 * SECOND - 1;
    expect(await ask("/games")).toEqual({ status: "current", value: "first" });
    expect(read).toHaveBeenCalledTimes(1);
    now = 30 * SECOND;
    answer("second");
    expect(await ask("/games")).toEqual({ status: "current", value: "second" });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("counts its age from the question, and not from a late answer", async () => {
    const { promise, resolve } = Promise.withResolvers<string>();
    read.mockReturnValueOnce(promise);
    const first = ask("/games");
    now = 4 * SECOND;
    resolve("first");
    await first;
    now = 30 * SECOND;
    answer("second");
    expect(await ask("/games")).toMatchObject({ value: "second" });
  });

  it("belongs to one address", async () => {
    answer("list");
    answer("game");
    await ask("/games");
    expect(await ask("/games/yarn")).toEqual({ status: "current", value: "game" });
  });
});

// [test:game-catalog/fr-018-expired#1]
describe("The backend is down and the last copy is 61 minutes old", () => {
  beforeEach(async () => {
    answer("first");
    await ask("/games");
    fail();
  });

  it.each([
    ["30 seconds", 30 * SECOND, 30],
    ["60 minutes", 60 * MINUTE, 3600],
  ])("uses a copy of %s, and says how old it is", async (_, age, seconds) => {
    now = age;
    expect(await ask("/games")).toEqual({ status: "outdated", value: "first" });
    expect(onOutdated).toHaveBeenCalledExactlyOnceWith(seconds);
  });

  it.each([
    ["60 minutes and a moment", 60 * MINUTE + 1],
    ["61 minutes", 61 * MINUTE],
  ])("is unavailable with a copy of %s", async (_, age) => {
    now = age;
    expect(await ask("/games")).toEqual({ status: "unavailable" });
    expect(onOutdated).not.toHaveBeenCalled();
  });
});

describe("A backend that does not answer", () => {
  it("is unavailable without a copy, and never says that something is missing", async () => {
    fail();
    expect(await ask("/games")).toEqual({ status: "unavailable" });
  });

  it("is asked again after 5 seconds, whatever address is opened meanwhile", async () => {
    fail();
    await ask("/games");
    now = 5 * SECOND - 1;
    expect(await ask("/games/yarn")).toEqual({ status: "unavailable" });
    expect(read).toHaveBeenCalledTimes(1);
    now = 5 * SECOND;
    answer("game");
    expect(await ask("/games/yarn")).toEqual({ status: "current", value: "game" });
  });
});

it("asks once for all visitors who come at the same time", async () => {
  answer("first");
  const answers = await Promise.all([ask("/games"), ask("/games"), ask("/games")]);
  expect(new Set(answers.map((one) => JSON.stringify(one))).size).toBe(1);
  expect(read).toHaveBeenCalledTimes(1);
});

it("keeps nothing about an address without content", async () => {
  answer("page");
  await ask("/pages/help");
  now = MINUTE;
  answer(undefined);
  expect(await ask("/pages/help")).toEqual({ status: "missing" });
  fail();
  expect(await ask("/pages/help")).toEqual({ status: "unavailable" });
});
