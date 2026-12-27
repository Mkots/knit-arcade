import memoryGrid from "@knit-arcade/memory-grid-server";
import { checkProperty, timeLimit } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { pass, startPlayStandIn, stayFor } from "./stand-ins.ts";

// Memory Grid in the server: the outcome of an attempt, and every message that leaves the server.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const GAME = { gid: "memory-grid", mod: "memory-grid" };
const SEED = "0123456789abcdef0123456789abcdef";
const ATTEMPTS = 1000;
/** The server allows 30 commands in a second. */
const BETWEEN_COMMANDS_MS = 40;

const viewSchema = z.object({
  cards: z.array(z.record(z.string(), z.unknown())).length(16),
  pairs: z.int(),
  mismatches: z.int(),
});
const resultSchema = z.object({
  outcome: z.enum(["completed", "defeated", "abandoned"]),
  score: z.int().min(0).max(1000),
  performance: z.int(),
  metrics: z.object({ pairs: z.int(), mismatches: z.int(), playSeconds: z.int().min(0).max(180) }),
});

type Command = { readonly kind: "open"; readonly card: number };
const open = (card: number): Command => ({ kind: "open", card });

/** A paid attempt whose cards the test knows. */
async function startAttempt(seed = SEED) {
  const { deck } = memoryGrid.create({ seed });
  const standIn = startPlayStandIn({ ...memoryGrid, create: () => memoryGrid.create({ seed }) });
  const connect = (purpose: "start" | "resume") => {
    const opened = standIn.openPage();
    opened.hello({ gameId: GAME.gid, mode: "paid", ticket: standIn.sign(purpose, GAME) });
    return opened;
  };
  let page = connect("start");
  const pages = [page];
  let seq = 0;
  await pass();

  const send = async (body: unknown): Promise<void> => {
    seq += 1;
    page.command(seq, body);
    await pass(BETWEEN_COMMANDS_MS);
  };
  /** The last state that the page got. */
  const view = (): z.infer<typeof viewSchema> => {
    const views = pages.flatMap(({ received }) => received.flatMap(viewOf));
    return viewSchema.parse(views.at(-1));
  };
  /** Both cards of a pair that is not found. The one that is closed comes first. */
  const nextPairs = (): Command[][] => {
    const { cards } = view();
    const left = deck.flatMap((_, index) => (cards[index]?.["state"] === "found" ? [] : [index]));
    return left
      .filter((index) => deck.indexOf(deck[index] ?? -1) === index)
      .map((index) => [index, deck.lastIndexOf(deck[index] ?? -1)])
      .map((pair) => pair.toSorted((a, b) => rank(cards[a]) - rank(cards[b])))
      .map((pair) => pair.map((index) => open(index + 1)));
  };
  return {
    ...standIn,
    deck,
    view,
    send,
    /** Every message of the server, as it was sent. */
    texts: () =>
      pages.flatMap(({ received }) => received.map((message) => JSON.stringify(message))),
    stay: (seconds: number) => stayFor(page, seconds * 1000),
    leave: async () => {
      page.send({ type: "exit" });
      await pass();
    },
    continueOnce: async (number: 1 | 2) => {
      page.send({ type: "continue", ticket: standIn.sign(number, GAME) });
      await pass();
    },
    interrupt: async (seconds: number) => {
      page.lose();
      await pass(seconds * 1000);
      page = connect("resume");
      pages.push(page);
      await pass();
      const welcome = page.ofType("welcome")[0];
      if (welcome !== undefined) seq = welcome.ack;
    },
    offers: () => pages.flatMap((each) => each.ofType("continue_offered")),
    findPair: async () => {
      const [pair = []] = nextPairs();
      await repeat(pair, send);
    },
    makeMismatch: async () => {
      const [first, second] = nextPairs();
      const cards = [first?.[0], second?.[0]].filter((command) => command !== undefined);
      if (cards.length === 2) await repeat(cards, send);
    },
    results: () => standIn.platform.ofKind("result").map(({ body }) => resultSchema.parse(body)),
  };
}

type Attempt = Awaited<ReturnType<typeof startAttempt>>;

const rank = (card: Record<string, unknown> | undefined): number =>
  card?.["state"] === "open" ? 1 : 0;

function viewOf(message: object): unknown[] {
  return "view" in message ? [message.view] : [];
}

/** Does this for each item, one after the other. */
async function repeat<Item>(
  items: readonly Item[],
  act: (item: Item) => Promise<void>,
): Promise<void> {
  // oxlint-disable-next-line no-await-in-loop -- a player does one thing after the other
  for (const item of items) await act(item);
}

const times = (count: number, act: () => Promise<void>): Promise<void> =>
  repeat(Array.from({ length: count }), act);

// [test:memory-grid/fr-009#1]
describe("A completed, a lost and an abandoned attempt each have one result", () => {
  it("completed, when all pairs are found", async () => {
    const attempt = await startAttempt();
    await times(3, attempt.makeMismatch);
    await attempt.stay(20);
    await times(8, attempt.findPair);
    await attempt.leave();
    await pass(120_000);
    expect(attempt.results()).toEqual([
      {
        outcome: "completed",
        score: 820,
        performance: 820,
        metrics: { pairs: 8, mismatches: 3, playSeconds: 20 },
      },
    ]);
  });

  it("defeated by mismatches, when the offer ends", async () => {
    const attempt = await startAttempt();
    await times(5, attempt.findPair);
    await times(10, attempt.makeMismatch);
    expect(attempt.offers()).toHaveLength(1);
    expect(attempt.results()).toEqual([]);
    await attempt.stay(60);
    expect(attempt.results()).toEqual([
      {
        outcome: "defeated",
        score: 250,
        performance: 250,
        metrics: { pairs: 5, mismatches: 10, playSeconds: 1 },
      },
    ]);
  });

  it("defeated by time, without an offer", async () => {
    const attempt = await startAttempt();
    await times(5, attempt.findPair);
    await attempt.stay(200);
    expect(attempt.offers()).toEqual([]);
    expect(attempt.results()).toMatchObject([
      { outcome: "defeated", score: 250, metrics: { pairs: 5, mismatches: 0, playSeconds: 180 } },
    ]);
  });

  it("abandoned, when the connection does not come back", async () => {
    const attempt = await startAttempt();
    await times(2, attempt.findPair);
    await attempt.interrupt(70);
    expect(attempt.results()).toMatchObject([{ outcome: "abandoned", score: 100 }]);
  });
});

// [test:memory-grid/fr-009-left#1]
it("The player leaves with 3 found pairs", async () => {
  const attempt = await startAttempt();
  await times(3, attempt.findPair);
  await attempt.leave();
  await pass(120_000);
  expect(attempt.results()).toMatchObject([
    { outcome: "abandoned", score: 150, performance: 150, metrics: { pairs: 3 } },
  ]);
});

// [test:memory-grid/fr-009-offer#1]
it("The player ends the attempt with 5 found pairs while a continue is offered", async () => {
  const attempt = await startAttempt();
  await times(5, attempt.findPair);
  await times(10, attempt.makeMismatch);
  expect(attempt.offers()).toHaveLength(1);
  await attempt.leave();
  await pass(120_000);
  expect(attempt.results()).toMatchObject([
    { outcome: "defeated", score: 250, performance: 250, metrics: { pairs: 5 } },
  ]);
});

/** What can happen to an attempt. */
type Event =
  | { readonly kind: "send"; readonly body: unknown }
  | { readonly kind: "find-pair" | "make-mismatch" | "continue" | "leave" }
  | { readonly kind: "stay" | "interrupt"; readonly seconds: number };

const only = (kind: "find-pair" | "make-mismatch" | "continue" | "leave") =>
  fc.constant<Event>({ kind });
const events = fc.array(
  fc.oneof(
    { weight: 60, arbitrary: only("find-pair") },
    { weight: 60, arbitrary: only("make-mismatch") },
    {
      weight: 60,
      arbitrary: fc
        .integer({ min: 1, max: 16 })
        .map((card): Event => ({ kind: "send", body: open(card) })),
    },
    {
      weight: 20,
      arbitrary: fc
        .oneof(fc.jsonValue(), fc.integer().map(open))
        .map((body): Event => ({ kind: "send", body })),
    },
    { weight: 40, arbitrary: only("continue") },
    {
      weight: 20,
      arbitrary: fc
        .integer({ min: 1, max: 30 })
        .map((seconds): Event => ({ kind: "stay", seconds })),
    },
    {
      weight: 8,
      arbitrary: fc
        .integer({ min: 1, max: 30 })
        .map((seconds): Event => ({ kind: "interrupt", seconds })),
    },
    { weight: 1, arbitrary: only("leave") },
  ),
  { minLength: 10, maxLength: 60, size: "max" },
);
const seeds = fc
  .array(fc.integer({ min: 0, max: 15 }), { minLength: 32, maxLength: 32 })
  .map((digits) => digits.map((digit) => digit.toString(16)).join(""));

async function apply(attempt: Attempt, event: Event): Promise<void> {
  switch (event.kind) {
    case "send":
      return attempt.send(event.body);
    case "find-pair":
      return attempt.findPair();
    case "make-mismatch":
      return attempt.makeMismatch();
    case "stay":
      return attempt.stay(event.seconds);
    case "interrupt":
      return attempt.interrupt(event.seconds);
    case "leave":
      return attempt.leave();
    case "continue":
      if (attempt.offers().length > 0)
        await attempt.continueOnce(attempt.offers().length > 1 ? 2 : 1);
  }
}

/** The messages that say more about the cards than their state and the motifs of the visible ones. */
function findSecrets(texts: readonly string[], deck: readonly number[], seed: string): string[] {
  return texts.filter((text) => {
    const message: unknown = JSON.parse(text);
    const views = z.object({ view: viewSchema }).safeParse(message).data;
    const allowed = views?.view.cards.map(({ state }, index) =>
      state === "closed" ? { state } : { state, motif: deck[index] },
    );
    const visible = allowed?.filter(({ state }) => state !== "closed").length ?? 0;
    return (
      text.includes(seed) ||
      text.split("motif").length !== visible + 1 ||
      JSON.stringify(views?.view.cards) !== JSON.stringify(allowed)
    );
  });
}

// [test:memory-grid/sc-002#1]
it(
  "Every generated attempt ends with exactly one correct result",
  { timeout: timeLimit(300_000) },
  async () => {
    const ends: Record<string, number> = {};
    await checkProperty(
      "One correct result",
      { arbitrary: fc.record({ seed: seeds, events }), cases: ATTEMPTS },
      async ({ seed, events: played }) => {
        const attempt = await startAttempt(seed);
        await repeat(played, (event) => apply(attempt, event));
        // By now each attempt has reached its end, whatever happened.
        await attempt.stay(300);
        vi.clearAllTimers();

        const results = attempt.results();
        expect(results).toHaveLength(1);
        const [result] = results;
        const { pairs = 0, mismatches = 0 } = result?.metrics ?? {};
        expect(result?.score).toBe(
          pairs * 50 + (pairs === 8 ? Math.max(0, 10 - mismatches) * 60 : 0),
        );
        expect(result?.performance).toBe(result?.score);
        expect(attempt.view()).toMatchObject({ pairs, mismatches });
        expect(result?.outcome === "completed").toBe(pairs === 8);
        expect(findSecrets(attempt.texts(), attempt.deck, seed)).toEqual([]);
        const [report] = attempt.platform.ofKind("result");
        const end = `${result?.outcome} after ${String(report?.body["continuesApplied"])} continues`;
        ends[end] = (ends[end] ?? 0) + 1;
      },
    );
    console.info("Ends of the generated attempts", ends);
    expect(Object.keys(ends)).toEqual(
      expect.arrayContaining([
        "completed after 0 continues",
        "completed after 1 continues",
        "defeated after 2 continues",
        "abandoned after 0 continues",
      ]),
    );
  },
);
