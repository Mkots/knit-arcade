import {
  ITEM_LEVELS,
  type LevelTrackDocument,
  levelTrackDocumentSchema,
  type Reason,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import {
  type Applied,
  createPermanentKind,
  type Definition,
  type DefinitionKind,
} from "../administration/index.ts";
import { definitionOf, levelTrackInUse, type LevelTracks } from "../seasons/index.ts";
import { itemsById } from "../shop/index.ts";
import { DEFAULT_TRACK, type LevelTrack } from "./default-track.ts";

const { items: itemsSchema } = levelTrackDocumentSchema.shape;

/** The kind `level-track`: which items the levels of a season grant. */
export function createLevelTrackKind({
  clock,
}: {
  readonly clock: () => Date;
}): DefinitionKind<LevelTrackDocument> {
  return createPermanentKind({
    kind: "level-track",
    schema: levelTrackDocumentSchema,
    apply: (tx, definition) => applyTrack(tx, definition, clock()),
  });
}

/** Accepts a version as a whole, or says everything that is wrong with it. */
// [impl:progression/fr-015#1]
async function applyTrack(
  tx: Transaction,
  { id, version, document: { title, items } }: Definition<LevelTrackDocument>,
  now: Date,
): Promise<Applied> {
  const reasons = [
    ...(await checkUse(tx, id, now)),
    ...checkLevels(items),
    ...(await checkItems(tx, items)),
  ];
  if (reasons.length > 0) return { status: "refused", reasons };
  const row = { version, title, items: JSON.stringify(items), accepted_at: now };
  await tx
    .insertInto("platform.level_track")
    .values({ id, ...row })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
  return { status: "accepted" };
}

async function checkUse(tx: Transaction, id: string, now: Date): Promise<Reason[]> {
  if (!(await levelTrackInUse(tx, id, now))) return [];
  const message = "A season with this track has started, or starts within a minute";
  return [{ field: "", code: "track_in_use", message }];
}

type TrackItems = LevelTrackDocument["items"];

function checkLevels(items: TrackItems): Reason[] {
  const levels = items.map(({ level }) => level);
  const missing = ITEM_LEVELS.filter((level) => !levels.includes(level)).map((level) => ({
    field: "items",
    code: "level_missing",
    message: `The item for level ${level} is missing`,
  }));
  const repeated = levels.flatMap((level, index) => {
    if (levels.indexOf(level) === index) return [];
    const message = `Level ${level} has an item already`;
    return [{ field: `items.${index}.level`, code: "level_repeated", message }];
  });
  return [...missing, ...repeated];
}

async function checkItems(tx: Transaction, items: TrackItems): Promise<Reason[]> {
  const known = await itemsById(
    tx,
    items.map(({ itemId }) => itemId),
  );
  return items.flatMap(({ itemId }, index) => {
    const refuse = (code: string, message: string): Reason[] => [
      { field: `items.${index}.itemId`, code, message },
    ];
    const first = items.find((other) => other.itemId === itemId);
    if (first !== undefined && first !== items[index]) {
      return refuse("item_repeated", `The item is already used for level ${first.level}`);
    }
    const item = known.get(itemId);
    if (item === undefined) return refuse("unknown_reference", "The platform has no such item");
    if (item.origin === "starter") return refuse("item_starter", "Every player owns this item");
    return [];
  });
}

/** What seasons may ask about tracks. */
export const levelTracks: LevelTracks = {
  exists: async (tx, trackId) => {
    const track = await tx
      .selectFrom("platform.level_track")
      .select("id")
      .where("id", "=", trackId)
      .executeTakeFirst();
    return track !== undefined;
  },
};

/** The items of a season. They are fixed before its start, so two answers during a season are never different. */
// [impl:progression/fr-016#1]
export async function trackOf(tx: Transaction, seasonId: string): Promise<LevelTrack> {
  const { levelTrackId } = await definitionOf(tx, seasonId);
  if (levelTrackId === null) return DEFAULT_TRACK;
  const { items } = await tx
    .selectFrom("platform.level_track")
    .select("items")
    .where("id", "=", levelTrackId)
    .executeTakeFirstOrThrow();
  return new Map(itemsSchema.parse(items).map(({ level, itemId }) => [level, itemId]));
}

/** The item of a level, or nothing for a level without one. */
export function itemOf(track: LevelTrack, level: number): string | undefined {
  const itemId = track.get(level);
  if (itemId === undefined && ITEM_LEVELS.includes(level)) {
    throw new Error(`The track has no item for level ${level}`);
  }
  return itemId;
}
