import type { AchievementList, Quests } from "@knit-arcade/contracts";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createGameProgress, describeAchievements, describeQuests } from "./progress.ts";

type Quest = Quests["quests"][number];
type Achievement = AchievementList["achievements"][number];

const NOW = "2027-01-10T09:30:00.000Z";
const EARLIER = "2027-01-04T09:00:00.000Z";
const LATER = "2027-01-20T00:00:00.000Z";

const quest = (change: Partial<Quest> = {}): Quest => ({
  id: "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a01",
  day: "2027-01-10",
  difficulty: "medium",
  kind: "total_performance",
  text: "Collect {target}",
  game: null,
  target: 1550,
  progress: 720,
  state: "open",
  reason: "usual_day",
  reward: { stitches: 90, xp: 50 },
  completedAt: null,
  ...change,
});

/** With as many unlocked tiers as `reached` says. */
const achievement = (reached: number, change: Partial<Achievement> = {}): Achievement => ({
  id: "0190f3c2-7b1e-7cc0-8a55-3f1a5d1e0001",
  state: "open",
  title: "Warming Up",
  description: "Finish paid sessions.",
  picture: null,
  metric: "settled_sessions",
  gameId: null,
  minimumPerformance: null,
  period: { kind: "permanent" },
  countsFrom: EARLIER,
  value: 37,
  tiers: (["bronze", "silver", "gold"] as const).map((tier, index) => ({
    tier,
    threshold: [10, 100, 500][index] ?? 0,
    reward: { stitches: 100, loyaltyBoosters: 0, xp: 100 },
    unlockedAt: index < reached ? EARLIER : null,
  })),
  ...change,
});

const describeAll = (...achievements: Achievement[]) =>
  describeAchievements(achievements, "yarn", Date.parse(NOW));

const open = () =>
  createGameProgress({ gameId: "yarn", language: "en", queryClient: new QueryClient() });
const lists = (reached: number) => ({
  quests: [{ text: "Collect 1,550", progress: reached, target: 1550, completed: false }],
  achievements: [],
});

describe("The quests for a game", () => {
  it("are those that it can advance, as complete sentences and without rewards", () => {
    const own = quest({
      text: "Reach {target} in {game}",
      game: { id: "yarn", title: "Yarn" },
      progress: 1550,
      state: "completed",
    });
    const other = quest({ game: { id: "wool", title: "Wool" } });
    expect(describeQuests([quest(), other, own], "yarn", "en")).toEqual([
      { text: "Collect 1,550", progress: 720, target: 1550, completed: false },
      { text: "Reach 1,550 in Yarn", progress: 1550, target: 1550, completed: true },
    ]);
  });
});

describe("The achievements for a game", () => {
  it("have the tier that was reached and the threshold of the next one", () => {
    const text = { title: "Warming Up", description: "Finish paid sessions.", progress: 37 };
    expect(describeAll(...[0, 1, 2, 3].map((reached) => achievement(reached)))).toEqual([
      { ...text, tier: "none", target: 10, completed: false },
      { ...text, tier: "bronze", target: 100, completed: false },
      { ...text, tier: "silver", target: 500, completed: false },
      { ...text, tier: "gold", target: null, completed: true },
    ]);
  });

  it("are only those that it can advance now", () => {
    const window = { kind: "window", startsAt: LATER, endsAt: LATER } as const;
    const listed = describeAll(
      achievement(0, { title: "Own", gameId: "yarn" }),
      achievement(0, { title: "Other", gameId: "wool" }),
      achievement(1, { title: "Ended", state: "ended" }),
      achievement(0, { title: "Not started", period: window, countsFrom: LATER }),
    );
    expect(listed.map(({ title }) => title)).toEqual(["Own"]);
  });
});

describe("The connection with a frame", () => {
  let progress = 0;
  let refusal: Response | undefined;
  const ask = vi.fn<typeof fetch>(async (path) => {
    if (refusal !== undefined) return refusal.clone();
    return Response.json(
      typeof path === "string" && path.includes("/quests")
        ? {
            day: "2027-01-10",
            endsAt: LATER,
            serverTime: NOW,
            replacementAvailable: true,
            quests: [quest({ progress })],
          }
        : { achievements: [] },
    );
  });
  const refuseWith = (status: number, code: string): void => {
    const error = { code, message: "Refused", requestId: "request-1" };
    refusal = Response.json({ error }, { status });
  };

  beforeEach(() => {
    progress = 0;
    refusal = undefined;
    vi.useFakeTimers({ now: Date.parse(NOW) });
    vi.stubGlobal("fetch", ask);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("answers in the language of the page, and always with the newest values", async () => {
    const { list } = open();
    await expect(list()).resolves.toEqual({ ok: true, result: lists(0) });
    progress = 300;
    await expect(list()).resolves.toEqual({ ok: true, result: lists(300) });
    expect(ask.mock.calls.slice(0, 2).map(([path]) => path)).toEqual([
      "/api/v1/quests?locale=en",
      "/api/v1/achievements?locale=en",
    ]);
  });

  it.each([
    [401, "sign_in_required", "sign_in_required"],
    [403, "account_blocked", "unavailable"],
    [503, "unavailable", "unavailable"],
  ])("answers %i %s with a code that the game knows", async (status, code, told) => {
    refuseWith(status, code);
    await expect(open().list()).resolves.toMatchObject({ ok: false, code: told });
  });

  it("tells each change after a settlement once", async () => {
    const { list, follow } = open();
    await list();
    const send = vi.fn<Parameters<typeof follow>[0]>();
    follow(send);
    await vi.advanceTimersByTimeAsync(1500);
    expect(send).not.toHaveBeenCalled();
    progress = 500;
    await vi.advanceTimersByTimeAsync(1000);
    expect(send.mock.calls).toEqual([["progress.updated", lists(500)]]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(1);
    // The first question, and then after 1, 2, 4, 6 and 9 seconds.
    expect(ask).toHaveBeenCalledTimes(2 * 6);
  });

  it("asks again after a failure", async () => {
    const { follow } = open();
    const send = vi.fn<Parameters<typeof follow>[0]>();
    refuseWith(503, "unavailable");
    follow(send);
    await vi.advanceTimersByTimeAsync(1500);
    refusal = undefined;
    await vi.advanceTimersByTimeAsync(1000);
    expect(send.mock.calls).toEqual([["progress.updated", lists(0)]]);
  });

  it("is quiet after the frame was closed", async () => {
    const { follow, stop } = open();
    const send = vi.fn<Parameters<typeof follow>[0]>();
    follow(send);
    stop();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(send).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });
});
