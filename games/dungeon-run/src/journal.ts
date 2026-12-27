import { z } from "zod";

/** The version of the form of the document. Every change of its fields raises it. */
export const JOURNAL_FORMAT = 1;

const MAX_RUNS = 1_000_000;

export const HERO_COLOURS = ["berry", "moss", "honey", "sky"] as const;
const heroColourSchema = z.enum(HERO_COLOURS);
export type HeroColour = z.infer<typeof heroColourSchema>;

/** Every field that is missing or invalid gets its default, and the others stay. */
// The tag of FR-016 belongs here.
const journalSchema = z.object({
  runs: z.int().min(0).max(MAX_RUNS).catch(0),
  deepestFloor: z.int().min(0).max(5).catch(0),
  tutorialClosed: z.boolean().catch(false),
  heroColour: heroColourSchema.catch("berry"),
});

/** What the game remembers about a player. It never has any influence on a run. */
export type Journal = z.infer<typeof journalSchema>;

/** What this window did since the last journal that the platform confirmed. */
export interface Changes {
  readonly runsAdded: number;
  readonly deepestFloor: number;
  readonly tutorialClosed: boolean;
  /** The colour chosen last, if one was chosen. */
  readonly heroColour: HeroColour | null;
}

export const NO_CHANGES: Changes = {
  runsAdded: 0,
  deepestFloor: 0,
  tutorialClosed: false,
  heroColour: null,
};

export function readJournal(document: unknown): Journal {
  const isObject = typeof document === "object" && document !== null;
  return journalSchema.parse(isObject ? document : {});
}

/** The stored journal of whichever device saved last, together with what this window did. */
export function applyChanges(journal: Journal, changes: Changes): Journal {
  return {
    runs: Math.min(MAX_RUNS, journal.runs + changes.runsAdded),
    deepestFloor: Math.max(journal.deepestFloor, changes.deepestFloor),
    tutorialClosed: journal.tutorialClosed || changes.tutorialClosed,
    heroColour: changes.heroColour ?? journal.heroColour,
  };
}

export function addChanges(one: Changes, next: Partial<Changes>): Changes {
  return {
    runsAdded: one.runsAdded + (next.runsAdded ?? 0),
    deepestFloor: Math.max(one.deepestFloor, next.deepestFloor ?? 0),
    tutorialClosed: one.tutorialClosed || (next.tutorialClosed ?? false),
    heroColour: next.heroColour ?? one.heroColour,
  };
}

export function hasChanges(changes: Changes): boolean {
  return (
    changes.runsAdded > 0 ||
    changes.deepestFloor > 0 ||
    changes.tutorialClosed ||
    changes.heroColour !== null
  );
}
