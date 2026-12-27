/** What a save compares itself with. After a deletion, only the revision is left. */
interface Stored {
  readonly revision: number;
  readonly formatVersion: number | null;
  /** As compact JSON. */
  readonly content: string | null;
}

interface Save {
  readonly expectedRevision: number;
  readonly formatVersion: number;
  /** As compact JSON. */
  readonly content: string;
}

type Decision = "saved" | "repeated" | "conflict" | "outdated";

/** Whether a save replaces the document. A game that has an old copy hears about that before anything else. */
// [impl:game-storage/fr-004#1]
// [impl:game-storage/fr-006#1]
export function decideSave(stored: Stored, save: Save): Decision {
  if (save.expectedRevision === stored.revision) {
    return save.formatVersion < (stored.formatVersion ?? 0) ? "outdated" : "saved";
  }
  const isRepeated =
    save.expectedRevision + 1 === stored.revision &&
    save.formatVersion === stored.formatVersion &&
    save.content === stored.content;
  return isRepeated ? "repeated" : "conflict";
}
