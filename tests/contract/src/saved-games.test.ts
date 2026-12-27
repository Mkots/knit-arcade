import { type Answer, refuse, type SavedGames, succeed } from "@knit-arcade/game-host";
import type { SavedDocument } from "@knit-arcade/game-protocol";
import type { GameConnection } from "@knit-arcade/game-sdk";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { openRunningFrame, proceed, standInForPlatform } from "./play-stand-ins.ts";

const NOTHING: SavedDocument = { revision: 0, formatVersion: null, document: null, savedAt: null };
const SAVED_AT = "2026-12-27T10:15:00.000Z";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** The platform of one player. It keeps a document for each game, and can refuse everything. */
function standInForSavedGames(documents: Record<string, SavedDocument> = {}) {
  let refusal: Extract<Answer<never>, { ok: false }> | undefined;
  const savedGames: SavedGames = {
    load: async (gameId) => refusal ?? succeed(documents[gameId] ?? NOTHING),
    save: async (gameId, { document, formatVersion, expectedRevision }) => {
      if (refusal !== undefined) return refusal;
      const current = documents[gameId] ?? NOTHING;
      if (current.revision !== expectedRevision) {
        return succeed({ saved: false, code: "storage_conflict", current });
      }
      const revision = expectedRevision + 1;
      documents[gameId] = { revision, formatVersion, document, savedAt: SAVED_AT };
      return succeed({ saved: true, revision, savedAt: SAVED_AT });
    },
  };
  return {
    documents,
    savedGames,
    refuseWith: (code: "unavailable" | "sign_in_required") => {
      refusal = refuse(code, "Refused by the test");
    },
  };
}

function expectStorage({ storage }: GameConnection): NonNullable<GameConnection["storage"]> {
  if (storage === undefined) throw new Error("The game may not save");
  return storage;
}

const open = async (savedGames?: SavedGames) => {
  const frame = await openRunningFrame(standInForPlatform(), {}, undefined, savedGames);
  return { ...frame, storage: expectStorage(frame.game) };
};
type OpenFrame = Awaited<ReturnType<typeof open>>;

/** What a game gets that commands and states still pass. */
async function playOn({ play, server, events }: OpenFrame): Promise<unknown> {
  await play.command({ move: "left" }).accepted;
  server.newest().send({ type: "state", serverSeq: 2, ack: 1, view: { floor: 2 } });
  await proceed();
  return events().at(-1);
}
const WENT_ON = ["play.state", { lastSeq: 1, view: { floor: 2 } }];

// [test:game-integration/fr-015#1]
it("A saved game is loaded and saved for the game of the frame", async () => {
  const other: SavedDocument = {
    revision: 3,
    formatVersion: 1,
    document: { of: "another game" },
    savedAt: SAVED_AT,
  };
  const { documents, savedGames } = standInForSavedGames({ yarn: other });
  const { storage } = await open(savedGames);
  await expect(storage.load()).resolves.toEqual(NOTHING);
  // A game that claims to be another one is not refused, but the claim has no effect.
  const claim = { gameId: "yarn", document: { runs: 1 }, formatVersion: 2, expectedRevision: 0 };
  await expect(storage.save(claim)).resolves.toEqual({
    saved: true,
    revision: 1,
    savedAt: SAVED_AT,
  });
  const saved = { revision: 1, formatVersion: 2, document: { runs: 1 }, savedAt: SAVED_AT };
  expect(documents).toEqual({ yarn: other, sandbox: saved });
  await expect(storage.load()).resolves.toEqual(saved);
});

// [test:game-integration/fr-015-conflict#1]
it("Another device saved first, and the game gets the current document", async () => {
  const current: SavedDocument = {
    revision: 5,
    formatVersion: 2,
    document: { runs: 9 },
    savedAt: SAVED_AT,
  };
  const { storage } = await open(standInForSavedGames({ sandbox: current }).savedGames);
  const late = { document: { runs: 8 }, formatVersion: 2, expectedRevision: 4 };
  await expect(storage.save(late)).resolves.toEqual({
    saved: false,
    code: "storage_conflict",
    current,
  });
  await expect(storage.save({ ...late, expectedRevision: 5 })).resolves.toMatchObject({
    saved: true,
  });
});

const save = { document: {}, formatVersion: 1, expectedRevision: 0 };

// [test:game-integration/fr-020#1]
it("Saved games, progress and purchases are unavailable, and the game goes on", async () => {
  const { savedGames, refuseWith } = standInForSavedGames();
  refuseWith("unavailable");
  const frame = await open(savedGames);
  const { storage, game } = frame;
  const unavailable = { code: "unavailable" };
  await expect(storage.load()).rejects.toMatchObject(unavailable);
  await expect(storage.save(save)).rejects.toMatchObject(unavailable);
  await expect(game.progress?.list()).rejects.toMatchObject(unavailable);
  await expect(game.purchases?.request("continue")).rejects.toMatchObject(unavailable);
  expect(await playOn(frame)).toEqual(WENT_ON);
});

// [test:game-integration/fr-020-signed-out#1]
it("The sign-in session ends while a game is running", async () => {
  const { savedGames, refuseWith } = standInForSavedGames();
  const frame = await open(savedGames);
  await expect(frame.storage.load()).resolves.toEqual(NOTHING);
  refuseWith("sign_in_required");
  await expect(frame.storage.save(save)).rejects.toMatchObject({ code: "sign_in_required" });
  await expect(frame.storage.load()).rejects.toMatchObject({ code: "sign_in_required" });
  expect(await playOn(frame)).toEqual(WENT_ON);
});
