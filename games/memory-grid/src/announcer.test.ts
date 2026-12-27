import type { MemoryGridView } from "@knit-arcade/memory-grid-server/messages";
import { describe, expect, test } from "vitest";

import { describeChange } from "./announcer.ts";
import { type ClientEvent, type ClientState, follow } from "./client-state.ts";
import {
  after,
  cardsWith,
  ended,
  offered,
  playing,
  started,
  stateEvent,
  viewWith,
} from "./known-views.ts";
import { en } from "./texts/en.ts";

const say = (state: ClientState, event: ClientEvent): string =>
  describeChange(state, follow(state, event), en);

const sayView = (from: Partial<MemoryGridView>, to: Partial<MemoryGridView>): string =>
  say(playing(viewWith(from)), stateEvent(viewWith(to)));

const at = (from: number, to: number): string =>
  sayView({ remainingSeconds: from }, { remainingSeconds: to });

const opened: MemoryGridView["lastTurn"] = { number: 1, kind: "opened", cards: [2] };
const button = { state: "open", motif: 1 } as const;
const hat = { state: "open", motif: 6 } as const;

describe("The announcements", () => {
  test("say what is left at the start, and after a return", () => {
    const loading = after({ type: "connected" }, started("demo"));
    expect(say(loading, stateEvent(viewWith()))).toBe(
      "16 cards lie face down. 10 mismatches and 180 seconds are left.",
    );
    const view = viewWith({
      pairs: 3,
      mismatches: 9,
      remainingSeconds: 101,
      lastTurn: { number: 8, kind: "mismatch", cards: [1, 2] },
    });
    const sentence = "The game goes on. 3 of 8 pairs found, 1 mismatch and 101 seconds left.";
    expect(say(after({ type: "connected" }, started("paid", true)), stateEvent(view))).toBe(
      sentence,
    );
    expect(say(follow(playing(view, "paid"), { type: "paused" }), stateEvent(view))).toBe(sentence);
  });

  test("name the card, and what is left after a pair and a mismatch", () => {
    const one = { cards: cardsWith({ 2: button }), lastTurn: opened };
    expect(sayView({}, one)).toBe("Row 1, column 2: Button.");
    expect(
      sayView(one, {
        cards: cardsWith({ 2: button, 16: { state: "found", motif: 1 } }),
        pairs: 1,
        lastTurn: { number: 2, kind: "pair", cards: [2, 16] },
      }),
    ).toBe("Row 4, column 4: Button. A pair. 1 of 8 pairs found, 10 mismatches left.");
    expect(
      sayView(one, {
        cards: cardsWith({ 2: button, 5: hat }),
        mismatches: 9,
        lastTurn: { number: 2, kind: "mismatch", cards: [2, 5] },
      }),
    ).toBe("Row 2, column 1: Hat. No match. 1 mismatch left.");
  });

  test("name both cards if a slow connection left out the first one", () => {
    expect(
      sayView(
        {},
        {
          cards: cardsWith({ 2: button, 5: hat }),
          mismatches: 1,
          lastTurn: { number: 2, kind: "mismatch", cards: [2, 5] },
        },
      ),
    ).toBe("Row 1, column 2: Button. Row 2, column 1: Hat. No match. 9 mismatches left.");
  });

  test("say the time at 60, 30 and 10 seconds, and nothing at other times", () => {
    expect([at(61, 60), at(31, 30), at(11, 10)]).toEqual([
      "60 seconds left.",
      "30 seconds left.",
      "10 seconds left.",
    ]);
    // Steps can be left out.
    expect(at(62, 58)).toBe("58 seconds left.");
    expect([at(180, 179), at(60, 59), at(10, 9), at(1, 0)]).toEqual(["", "", "", ""]);
  });

  test("say an interruption, an offer and each end", () => {
    const paid = playing(viewWith({ mismatches: 10, pairs: 4, score: 200 }), "paid");
    expect(say(paid, { type: "paused" })).toContain("The connection is interrupted.");
    expect(say(paid, offered)).toBe(
      "Out of mismatches. Your score is 200. A continue gives you 3 more mismatches, and you can still reach 400 at most. You have 30 seconds to decide.",
    );
    expect(say(paid, ended("defeated", 200))).toBe("Out of mismatches. Score 200.");
    expect(say(paid, ended("abandoned", 200))).toBe("The attempt was ended. Score 200.");
    expect(say(playing(), ended("completed", 820))).toBe("All pairs found. Score 820.");
    expect(say(playing(viewWith({ remainingSeconds: 0 })), ended("defeated", 50))).toBe(
      "Time is up. Score 50.",
    );
    expect(say(playing(), ended("failed", null))).toContain("The connection was lost");
  });

  test("say nothing if nothing changed", () => {
    expect(sayView({}, {})).toBe("");
    const over = follow(playing(), ended("completed", 1000));
    expect(say(over, stateEvent(viewWith()))).toBe("");
  });
});
