import { describe, expect, test } from "vitest";

import { follow } from "./client-state.ts";
import { after, ended, offered, playing, started, stateEvent, viewWith } from "./known-views.ts";

describe("The state of the client", () => {
  test("has no board before the first state of an attempt", () => {
    expect(after()).toEqual({ screen: "connecting" });
    expect(after({ type: "connected" })).toMatchObject({ screen: "loading", mode: undefined });
    expect(after({ type: "connected" }, stateEvent(viewWith()))).toMatchObject({
      screen: "loading",
    });
    expect(after({ type: "connected" }, started("paid"))).toMatchObject({
      screen: "loading",
      mode: "paid",
    });
  });

  test("has only what the last state says", () => {
    const first = playing(viewWith({ pairs: 3, score: 150 }));
    const next = follow(first, stateEvent(viewWith({ mismatches: 1 })));
    expect(next).toEqual({ screen: "playing", mode: "demo", view: viewWith({ mismatches: 1 }) });
  });

  test("keeps the board during an interruption, until the server says what is true", () => {
    const view = viewWith({ pairs: 1, score: 50 });
    const paused = follow(playing(view, "paid"), { type: "paused" });
    expect(paused).toEqual({ screen: "paused", mode: "paid", view });
    expect(follow(paused, stateEvent(viewWith({ pairs: 2 })))).toMatchObject({
      screen: "playing",
      view: { pairs: 2 },
    });
    expect(follow(paused, ended("abandoned", 50))).toMatchObject({ screen: "ended", score: 50 });
  });

  test("goes on after an offer, or ends with it", () => {
    const defeated = playing(viewWith({ mismatches: 10 }), "paid");
    const offer = follow(defeated, offered);
    expect(offer).toMatchObject({ screen: "offered", remainingMs: 30_000 });
    expect(follow(offer, stateEvent(viewWith({ mismatches: 10, allowance: 13 })))).toMatchObject({
      screen: "playing",
    });
    expect(follow(offer, ended("defeated", 0))).toMatchObject({ screen: "ended", score: 0 });
  });

  test("keeps the result until another attempt starts", () => {
    const over = follow(playing(), ended("completed", 1000));
    expect(over).toMatchObject({ screen: "ended", outcome: "completed", score: 1000 });
    expect(follow(over, stateEvent(viewWith()))).toBe(over);
    expect(follow(over, { type: "paused" })).toBe(over);
    expect(follow(over, ended("failed", null))).toBe(over);
    expect(follow(over, started("demo"))).toMatchObject({ screen: "loading", mode: "demo" });
  });

  test("has no result after a technical failure", () => {
    expect(follow(playing(), ended("failed", null))).toEqual({
      screen: "lost",
      mode: "demo",
      view: viewWith(),
    });
  });

  test("trusts no view that it does not know, and sends nothing more", () => {
    const outdated = follow(playing(), stateEvent({ cards: [] }));
    expect(outdated).toEqual({ screen: "outdated" });
    expect(follow(outdated, stateEvent(viewWith()))).toBe(outdated);
  });

  test("ends with the connection to the platform", () => {
    const closed = follow(playing(), { type: "closed" });
    expect(closed).toEqual({ screen: "closed" });
    expect(follow(closed, started("demo"))).toBe(closed);
  });
});
