import { GameSdkError, type SavedGame, type SaveResult, type Storage } from "@knit-arcade/game-sdk";

import {
  addChanges,
  applyChanges,
  type Changes,
  hasChanges,
  type Journal,
  JOURNAL_FORMAT,
  NO_CHANGES,
  readJournal,
} from "./journal.ts";

export interface JournalKeeper {
  /** The journal with everything that this window did, saved or not. */
  readonly journal: () => Journal;
  /** Whether something could not be loaded or saved. */
  readonly hasFailed: () => boolean;
  readonly load: () => Promise<void>;
  /** Remembers changes, and saves them as soon as possible. */
  readonly remember: (changes: Partial<Changes>) => Promise<void>;
}

interface JournalKeeperOptions {
  /** Missing if the platform offers no saved games. The journal then lives as long as the window. */
  readonly storage: Storage | undefined;
  readonly onChange: () => void;
}

/** Keeps the unsaved changes apart from the last known journal, so that they fit to whatever another device saved. */
// The tag of FR-017 belongs here.
export function createJournalKeeper({ storage, onChange }: JournalKeeperOptions): JournalKeeper {
  let stored = readJournal({});
  let revision = 0;
  /** Changes on their way to the platform, and those that came later. */
  let sending = NO_CHANGES;
  let unsaved = NO_CHANGES;
  let failed = false;
  /** Without a loaded journal, and with a newer format, saving would destroy something. */
  let maySave = false;
  let running: Promise<void> | undefined;

  function take(saved: SavedGame): void {
    maySave = (saved.formatVersion ?? 0) <= JOURNAL_FORMAT;
    stored = readJournal(maySave ? saved.document : {});
    revision = saved.revision;
    failed = !maySave;
  }

  async function saveUntilDone(open: Storage): Promise<void> {
    if (!maySave || failed || !hasChanges(unsaved)) return;
    sending = unsaved;
    unsaved = NO_CHANGES;
    const isSaved = await saveSent(open).catch(() => false);
    if (!isSaved) unsaved = addChanges(sending, unsaved);
    sending = NO_CHANGES;
    failed = !isSaved;
    onChange();
    // One after the other, because each one needs the revision of the last.
    await saveUntilDone(open);
  }

  /** Saves, and after a conflict once more on top of what the other device saved. */
  async function saveSent(open: Storage): Promise<boolean> {
    const first = await saveJournal(open);
    if (first.saved) return true;
    take(first.current);
    return maySave && (await saveJournal(open)).saved;
  }

  async function saveJournal(open: Storage): Promise<SaveResult> {
    const document = applyChanges(stored, sending);
    const request = { document, formatVersion: JOURNAL_FORMAT, expectedRevision: revision };
    const result = await open.save(request).catch((error: unknown) => {
      // Without an answer nobody knows if it was saved. The platform answers the same save like the first one.
      if (error instanceof GameSdkError && error.code === "timeout") return open.save(request);
      throw error;
    });
    if (result.saved) {
      stored = document;
      revision = result.revision;
    }
    return result;
  }

  return {
    journal: () => applyChanges(applyChanges(stored, sending), unsaved),
    hasFailed: () => failed,
    load: async () => {
      if (storage === undefined) return;
      try {
        take(await storage.load());
      } catch {
        failed = true;
      }
      onChange();
    },
    remember: async (changes) => {
      unsaved = addChanges(unsaved, changes);
      onChange();
      if (storage === undefined || !maySave) return;
      // A new reason to save is also a new try after a failure.
      failed = false;
      running ??= saveUntilDone(storage).finally(() => {
        running = undefined;
      });
      await running;
    },
  };
}
