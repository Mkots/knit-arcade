import type { MethodPayloads, MethodResults, SavedDocument } from "@knit-arcade/game-protocol";

import { type Answer, type GameFunctions, refuse, succeed } from "./services.ts";

type Save = MethodPayloads["storage.save"];
type SaveResult = MethodResults["storage.save"];

/** The rate of saves is limited like on the platform: 5 at once, and then one every 2 seconds. */
const SAVES_AT_ONCE = 5;
const REFILL_MS = 2000;

/** One document that is gone with the frame. The rules are those for saved games of players. */
export function createDemoStorage(
  now: () => number,
): Pick<Required<GameFunctions["methods"]>, "storage.load" | "storage.save"> {
  let saved: SavedDocument = { revision: 0, formatVersion: null, document: null, savedAt: null };
  /** The save that made the present revision. Whoever repeats it gets the same answer. */
  let last: { readonly text: string; readonly result: SaveResult } | undefined;
  let places = SAVES_AT_ONCE;
  let filledAt = now();

  const takePlace = (): number => {
    const instant = now();
    places = Math.min(SAVES_AT_ONCE, places + (instant - filledAt) / REFILL_MS);
    filledAt = instant;
    if (places < 1) return Math.ceil((1 - places) * REFILL_MS);
    places -= 1;
    return 0;
  };

  const save = (request: Save): Answer<SaveResult> => {
    const waitMs = takePlace();
    if (waitMs > 0) return refuse("rate_limited", "Too many saves", waitMs);
    const text = JSON.stringify(request);
    if (last?.text === text) return succeed(last.result);

    const { document, formatVersion, expectedRevision } = request;
    if (expectedRevision !== saved.revision) {
      return succeed({ saved: false, code: "storage_conflict", current: saved });
    }
    if (formatVersion < (saved.formatVersion ?? 0)) {
      return refuse("storage_format_outdated", "A newer version of the game has saved");
    }
    const revision = saved.revision + 1;
    const savedAt = new Date().toISOString();
    saved = { revision, formatVersion, document, savedAt };
    last = { text, result: { saved: true, revision, savedAt } };
    return succeed(last.result);
  };

  return { "storage.load": () => succeed(saved), "storage.save": save };
}
