import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSavedGames } from "./saved-games.ts";

const request = { document: { runs: 5 }, formatVersion: 2, expectedRevision: 6 };
const current = {
  revision: 7,
  formatVersion: 2,
  document: { runs: 4 },
  savedAt: "2026-12-27T10:15:00.000Z",
};

const ask = vi.fn<typeof fetch>();
const answer = (status: number, body: unknown, headers: HeadersInit = {}): Response =>
  new Response(JSON.stringify(body), { status, headers });
const refusal = (status: number, code: string, details?: object): Response =>
  answer(
    status,
    { error: { code, message: "Refused", requestId: "request-1", details } },
    { "retry-after": "2" },
  );

beforeEach(() => vi.stubGlobal("fetch", ask));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("The saved games of the player", () => {
  it("are loaded and saved at the address of the game", async () => {
    ask.mockResolvedValueOnce(answer(200, current));
    await expect(createSavedGames().load("yarn")).resolves.toEqual({ ok: true, result: current });
    const { savedAt } = current;
    ask.mockResolvedValueOnce(answer(200, { revision: 7, savedAt }));
    await expect(createSavedGames().save("yarn", request)).resolves.toEqual({
      ok: true,
      result: { saved: true, revision: 7, savedAt },
    });
    expect(ask.mock.calls.map(([path, { method, body } = {}]) => [path, method, body])).toEqual([
      ["/api/v1/game-storage/yarn", "GET", undefined],
      ["/api/v1/game-storage/yarn", "PUT", JSON.stringify(request)],
    ]);
  });

  it("answer a conflict with the current document", async () => {
    ask.mockResolvedValueOnce(refusal(409, "storage_conflict", { current }));
    await expect(createSavedGames().save("yarn", request)).resolves.toEqual({
      ok: true,
      result: { saved: false, code: "storage_conflict", current },
    });
  });

  it.each([
    [401, "sign_in_required", { code: "sign_in_required" }],
    [404, "not_found", { code: "not_found" }],
    [409, "storage_format_outdated", { code: "storage_format_outdated" }],
    [413, "storage_too_large", { code: "storage_too_large" }],
    [429, "rate_limited", { code: "rate_limited", retryAfterMs: 2000 }],
    [400, "invalid_request", { code: "invalid_message" }],
    [403, "account_blocked", { code: "unavailable" }],
    [503, "unavailable", { code: "unavailable" }],
  ])("pass %i %s on", async (status, code, refused) => {
    ask.mockImplementation(() => Promise.resolve(refusal(status, code)));
    const games = createSavedGames();
    await expect(games.save("yarn", request)).resolves.toMatchObject({ ok: false, ...refused });
    await expect(games.load("yarn")).resolves.toMatchObject({ ok: false, ...refused });
  });

  it("are unavailable without an answer", async () => {
    ask.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(createSavedGames().load("yarn")).resolves.toMatchObject({ code: "unavailable" });
  });
});
