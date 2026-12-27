import {
  GameSdkError,
  type SavedGame,
  type SaveRequest,
  type SaveResult,
} from "@knit-arcade/game-sdk";
import { expect, it } from "vitest";

import { createJournalKeeper, type JournalKeeper } from "./journal-saving.ts";
import { applyChanges, type Journal, NO_CHANGES, readJournal } from "./journal.ts";

const DEFAULTS: Journal = {
  runs: 0,
  deepestFloor: 0,
  tutorialClosed: false,
  heroColour: "berry",
};
const NOTHING_SAVED: SavedGame = {
  revision: 0,
  formatVersion: null,
  document: null,
  savedAt: null,
};
const SAVED_AT = "2026-12-27T12:00:00.000Z";

function save(document: Record<string, unknown>, revision = 1, formatVersion = 1): SavedGame {
  return { revision, formatVersion, document, savedAt: SAVED_AT };
}

/** The saved game of one player on the platform. A failure replaces the next answers. */
class StandIn {
  saved: SavedGame = NOTHING_SAVED;
  readonly requests: SaveRequest[] = [];
  readonly failures: ("before" | "after")[] = [];
  isBroken = false;

  readonly storage = {
    load: (): Promise<SavedGame> =>
      this.isBroken
        ? Promise.reject(new GameSdkError("unavailable", ""))
        : Promise.resolve(this.saved),
    save: (request: SaveRequest): Promise<SaveResult> => {
      this.requests.push(request);
      if (this.isBroken) return Promise.reject(new GameSdkError("unavailable", ""));
      const isRepeated = JSON.stringify(this.saved.document) === JSON.stringify(request.document);
      if (request.expectedRevision !== this.saved.revision && !isRepeated) {
        return Promise.resolve({ saved: false, code: "storage_conflict", current: this.saved });
      }
      if (!isRepeated) {
        this.saved = save(request.document, this.saved.revision + 1, request.formatVersion);
      }
      if (this.failures.shift() === "after") return Promise.reject(new GameSdkError("timeout", ""));
      return Promise.resolve({ saved: true, revision: this.saved.revision, savedAt: SAVED_AT });
    },
  };

  /** A window that opens the game. */
  async open(): Promise<JournalKeeper> {
    const keeper = createJournalKeeper({ storage: this.storage, onChange: () => undefined });
    await keeper.load();
    return keeper;
  }
}

// The tag of the test FR-016 belongs here.
it("is there again after the next start", async () => {
  const platform = new StandIn();
  const first = await platform.open();
  await first.remember({ tutorialClosed: true });
  await first.remember({ heroColour: "sky" });
  await first.remember({ runsAdded: 1, deepestFloor: 3 });
  await first.remember({ runsAdded: 1, deepestFloor: 2 });
  expect(platform.saved.formatVersion).toBe(1);

  const second = await platform.open();
  expect(second.journal()).toEqual({
    runs: 2,
    deepestFloor: 3,
    tutorialClosed: true,
    heroColour: "sky",
  });
  expect(second.hasFailed()).toBe(false);
});

// The tag of the test FR-016 empty belongs here.
it("has its defaults for a player without a journal", async () => {
  const keeper = await new StandIn().open();
  expect(keeper.journal()).toEqual(DEFAULTS);
  expect(keeper.hasFailed()).toBe(false);
});

// The tag of the test FR-016 invalid belongs here.
it.each<[Record<string, unknown>, Partial<Journal>]>([
  [
    { runs: 4, deepestFloor: 5, tutorialClosed: true, heroColour: "tartan" },
    { runs: 4, deepestFloor: 5, tutorialClosed: true },
  ],
  [
    { runs: -1, deepestFloor: 6, tutorialClosed: "yes", heroColour: "moss" },
    { heroColour: "moss" },
  ],
  [{ runs: 1.5, deepestFloor: 2, extra: "thing" }, { deepestFloor: 2 }],
])("only loses the invalid fields of %j", async (document, expected) => {
  const platform = new StandIn();
  platform.saved = save(document);
  expect((await platform.open()).journal()).toEqual({ ...DEFAULTS, ...expected });
});

// The tag of the test FR-017 belongs here.
it("keeps the game playable if the journal cannot be loaded or saved, and says so", async () => {
  const platform = new StandIn();
  platform.isBroken = true;
  const withoutLoading = await platform.open();
  expect(withoutLoading.hasFailed()).toBe(true);
  platform.isBroken = false;
  await withoutLoading.remember({ runsAdded: 1, deepestFloor: 2 });
  expect(withoutLoading.journal()).toMatchObject({ runs: 1, deepestFloor: 2 });
  expect(withoutLoading.hasFailed()).toBe(true);
  // It could overwrite a journal that it never saw.
  expect(platform.requests).toEqual([]);

  const keeper = await platform.open();
  platform.isBroken = true;
  await keeper.remember({ runsAdded: 1, deepestFloor: 4 });
  expect(keeper.hasFailed()).toBe(true);
  expect(keeper.journal().runs).toBe(1);
  // The next reason to save saves both.
  platform.isBroken = false;
  await keeper.remember({ runsAdded: 1, deepestFloor: 1 });
  expect(keeper.hasFailed()).toBe(false);
  expect(platform.saved.document).toMatchObject({ runs: 2, deepestFloor: 4 });
});

// The tag of the test FR-017 newer belongs here.
it("never saves over a journal in a format that it does not know", async () => {
  const platform = new StandIn();
  const newer = save({ runs: 9, badge: "gold" }, 7, 2);
  platform.saved = newer;
  const keeper = await platform.open();
  expect(keeper.journal()).toEqual(DEFAULTS);
  expect(keeper.hasFailed()).toBe(true);
  await keeper.remember({ runsAdded: 1, deepestFloor: 5 });
  expect(platform.requests).toEqual([]);

  // Another device brought the newer format in the meantime.
  platform.saved = save({ runs: 1 });
  const older = await platform.open();
  platform.saved = newer;
  await older.remember({ runsAdded: 1 });
  await older.remember({ runsAdded: 1 });
  expect(platform.saved).toEqual(newer);
  expect(platform.requests).toHaveLength(1);
  expect(older.hasFailed()).toBe(true);
});

// The tag of the test FR-017 conflict belongs here.
it("joins its own run with 3 runs that another device saved in between", async () => {
  const platform = new StandIn();
  platform.saved = save({ runs: 5, deepestFloor: 2, tutorialClosed: false, heroColour: "berry" });
  const keeper = await platform.open();
  platform.saved = save({ runs: 8, deepestFloor: 3, tutorialClosed: true, heroColour: "moss" }, 4);
  await keeper.remember({ runsAdded: 1, deepestFloor: 2 });
  const joined = { runs: 9, deepestFloor: 3, tutorialClosed: true, heroColour: "moss" };
  expect(keeper.journal()).toEqual(joined);
  expect(platform.saved).toMatchObject({ document: joined, revision: 5 });
  expect(platform.requests).toHaveLength(2);
  expect(keeper.hasFailed()).toBe(false);

  // The colour chosen in this window wins.
  platform.saved = save({ ...joined, heroColour: "sky" }, 6);
  await keeper.remember({ heroColour: "honey" });
  expect(platform.saved.document).toEqual({ ...joined, heroColour: "honey" });
});

it("repeats a save that got no answer, without counting its run twice", async () => {
  const platform = new StandIn();
  const keeper = await platform.open();
  platform.failures.push("after");
  await keeper.remember({ runsAdded: 1, deepestFloor: 1 });
  expect(platform.requests).toHaveLength(2);
  expect(platform.requests[0]).toEqual(platform.requests[1]);
  expect(platform.saved).toMatchObject({ revision: 1, document: { runs: 1 } });
  expect(keeper.hasFailed()).toBe(false);
});

it("saves one change after the other", async () => {
  const platform = new StandIn();
  const keeper = await platform.open();
  await Promise.all([
    keeper.remember({ tutorialClosed: true }),
    keeper.remember({ heroColour: "moss" }),
    keeper.remember({ runsAdded: 1 }),
  ]);
  expect(platform.requests.map(({ expectedRevision }) => expectedRevision)).toEqual([0, 1]);
  expect(platform.saved.document).toEqual({
    ...DEFAULTS,
    tutorialClosed: true,
    heroColour: "moss",
    runs: 1,
  });
});

it("never counts more runs than its format allows", () => {
  const full = readJournal({ runs: 1_000_000 });
  expect(applyChanges(full, { ...NO_CHANGES, runsAdded: 1 }).runs).toBe(1_000_000);
});
