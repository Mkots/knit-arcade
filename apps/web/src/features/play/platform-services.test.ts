import type { GameSession } from "@knit-arcade/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPaidSession, declineReason } from "./platform-services.ts";

const session: GameSession = {
  id: "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10",
  game: { id: "yarn", title: "Yarn" },
  state: "charged",
  manifest: { id: "yarn" },
  stake: 50,
  tournamentId: null,
  chargedAt: "2026-12-27T12:00:00.000Z",
  startedAt: null,
  endedAt: null,
  continues: [],
  offer: null,
  result: null,
  effects: null,
  refund: null,
};
const choice = {
  mode: "paid",
  stake: 50,
  operationKey: "0199d2b0-5555-7000-8000-000000000005",
} as const;

const ask = vi.fn<typeof fetch>();
const onSession = vi.fn<(session: GameSession) => void>();

const answer = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status });
const refusal = (status: number, code: string): Response =>
  answer(status, { error: { code, message: "Refused", requestId: "request-1" } });

const start = () =>
  createPaidSession({ launch: { kind: "paid", choice }, gameId: "yarn", onSession });
const resume = () =>
  createPaidSession({ launch: { kind: "resume", session }, gameId: "yarn", onSession });
const requests = () =>
  ask.mock.calls.map(([path, { method, headers, body } = {}]) => ({
    path,
    method,
    key: new Headers(headers).get("idempotency-key"),
    body: typeof body === "string" ? JSON.parse(body) : undefined,
  }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", ask);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("The start of a paid session", () => {
  it("charges the choice with its key", async () => {
    ask.mockResolvedValueOnce(answer(201, { session, ticket: "ticket-1" }));
    await expect(start().begin()).resolves.toEqual({
      status: "open",
      ticket: "ticket-1",
      continueTicket: null,
    });
    expect(requests()).toEqual([
      {
        path: "/api/v1/game-sessions",
        method: "POST",
        key: choice.operationKey,
        body: { gameId: "yarn", stake: 50, tournamentId: null },
      },
    ]);
    expect(onSession).toHaveBeenCalledWith(session);
  });

  it("is repeated with the same key when an answer is lost", async () => {
    ask
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(refusal(503, "unavailable"))
      .mockResolvedValueOnce(answer(200, { session, ticket: "ticket-1" }));
    const begun = start().begin();
    await vi.advanceTimersByTimeAsync(3000);
    await expect(begun).resolves.toMatchObject({ status: "open" });
    expect(new Set(requests().map(({ key }) => key))).toEqual(new Set([choice.operationKey]));
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("gives up after 4 attempts", async () => {
    ask.mockRejectedValue(new TypeError("Failed to fetch"));
    const begun = start().begin();
    await vi.advanceTimersByTimeAsync(7000);
    await expect(begun).resolves.toEqual({ status: "refused", reason: "unavailable" });
    expect(ask).toHaveBeenCalledTimes(4);
  });

  it("is not repeated when it was refused", async () => {
    ask.mockResolvedValueOnce(refusal(409, "insufficient_balance"));
    await expect(start().begin()).resolves.toEqual({
      status: "refused",
      reason: "insufficient_balance",
    });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("finds a session that has ended before the page was loaded again", async () => {
    ask.mockResolvedValueOnce(answer(200, { session, ticket: null }));
    await expect(start().begin()).resolves.toEqual({ status: "ended" });
    expect(onSession).toHaveBeenCalledWith(session);
  });
});

describe("An open session", () => {
  const path = `/api/v1/game-sessions/${session.id}`;

  it("goes on with new tickets and without a charge", async () => {
    const tickets = { ticket: "ticket-2", continueTicket: "continue-1" };
    ask.mockResolvedValueOnce(answer(200, tickets));
    await expect(resume().begin()).resolves.toEqual({ status: "open", ...tickets });
    expect(requests()).toEqual([
      { path: `${path}/ticket`, method: "POST", key: null, body: undefined },
    ]);
  });

  it("tells an end from a platform that does not answer", async () => {
    ask.mockResolvedValueOnce(refusal(409, "session_closed"));
    await expect(resume().renew()).resolves.toEqual({ status: "ended" });
    ask.mockResolvedValueOnce(refusal(503, "unavailable"));
    await expect(resume().renew()).resolves.toEqual({ status: "unavailable" });
    ask.mockResolvedValueOnce(refusal(503, "unavailable"));
    await expect(resume().begin()).resolves.toEqual({ status: "refused", reason: "unavailable" });
  });

  it("is cancelled with one key, and says if that is not possible any more", async () => {
    const refunded = {
      ...session,
      state: "refunded",
      refund: { reason: "player_cancelled", amount: 50 },
    } as const;
    ask
      .mockResolvedValueOnce(refusal(503, "unavailable"))
      .mockResolvedValueOnce(answer(200, { session: refunded }));
    const paid = resume();
    await expect(paid.cancel()).resolves.toBe("unavailable");
    await expect(paid.cancel()).resolves.toBe("cancelled");
    expect(onSession).toHaveBeenLastCalledWith(refunded);
    const [first, second] = requests();
    expect(first).toMatchObject({ path: `${path}/cancel`, key: expect.any(String) });
    expect(second?.key).toBe(first?.key);

    ask.mockResolvedValueOnce(refusal(409, "not_cancellable"));
    await expect(paid.cancel()).resolves.toBe("not_cancellable");
  });
});

const wallet = (beads: number) => ({
  beads,
  stitches: 0,
  refill: { state: "balance_sufficient", belowBeads: 10, fillsUpTo: 500, nextAt: null },
});

/** Answers the two questions that come before the player is asked. */
const answerQuote = (known: GameSession, beads = 950): void => {
  ask.mockResolvedValueOnce(answer(200, known)).mockResolvedValueOnce(answer(200, wallet(beads)));
};

describe("A purchase in a session", () => {
  const path = `/api/v1/game-sessions/${session.id}`;
  const offer = { number: 1, price: 25, expiresAt: "2026-12-27T12:01:00.000Z" } as const;
  const lost: GameSession = { ...session, state: "awaiting_continue", offer };
  const refunded: GameSession = {
    ...session,
    state: "refunded",
    refund: { reason: "module_crash", amount: 50 },
  };
  const { signal } = new AbortController();

  it("has the price of the platform, and sends the offered number with its key", async () => {
    answerQuote(lost);
    const quote = await resume().quote("continue");
    if (quote.status !== "offered") throw new Error("Nothing is offered");
    expect(quote).toMatchObject({ price: 25, balance: 950 });
    ask
      .mockResolvedValueOnce(refusal(503, "unavailable"))
      .mockResolvedValueOnce(answer(200, { session: lost, continueTicket: "continue-1" }));
    await expect(quote.buy("key-1", signal)).resolves.toEqual({ status: "unanswered" });
    await expect(quote.buy("key-1", signal)).resolves.toEqual({
      status: "bought",
      ticket: "continue-1",
    });
    const paid = { path: `${path}/continues`, method: "POST", key: "key-1", body: { number: 1 } };
    expect(requests().slice(2)).toEqual([paid, paid]);
  });

  it("begins an extra attempt with the stake of the session that has ended", async () => {
    answerQuote(refunded, 30);
    const services = resume();
    const quote = await services.quote("extra_attempt");
    if (quote.status !== "offered") throw new Error("Nothing is offered");
    expect(quote).toMatchObject({ price: 50, balance: 30 });
    const next = { ...session, id: "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d11" };
    ask.mockResolvedValueOnce(answer(201, { session: next, ticket: "ticket-2" }));
    await expect(quote.buy("key-2", signal)).resolves.toEqual({
      status: "bought",
      ticket: "ticket-2",
    });
    expect(requests().at(-1)).toMatchObject({ body: { extraAttemptOf: session.id } });
    expect(onSession).toHaveBeenLastCalledWith(next);

    // From now on, everything is about the new session.
    ask.mockResolvedValueOnce(answer(200, { ticket: "ticket-3", continueTicket: null }));
    await services.renew();
    expect(requests().at(-1)?.path).toBe(`/api/v1/game-sessions/${next.id}/ticket`);
  });

  it("waits for a platform that is behind the Game Server", async () => {
    answerQuote({ ...session, state: "active" });
    await expect(resume().quote("continue")).resolves.toEqual({ status: "pending" });
    answerQuote(lost);
    await expect(resume().quote("extra_attempt")).resolves.toEqual({ status: "pending" });
    answerQuote(refunded);
    await expect(resume().quote("continue")).resolves.toEqual({
      status: "declined",
      reason: "not_available",
    });
  });

  it.each([
    ["insufficient_balance", "insufficient_balance"],
    ["sign_in_required", "sign_in_required"],
    ["tournament_not_available", "not_available"],
    ["part_closed", "not_available"],
    ["account_blocked", "not_available"],
    ["unavailable", "unavailable"],
    ["something_new", "unavailable"],
  ])("tells the game about %s with the reason %s", (code, reason) => {
    expect(declineReason(code)).toBe(reason);
  });
});
