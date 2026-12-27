import { type BannerDocument, MAX_LEVEL } from "@knit-arcade/contracts";

/** The fields that decide who sees an entry, and when. A banner and a promo tile have the same ones. */
export type Conditions = Pick<
  BannerDocument,
  "audience" | "levels" | "startsAt" | "endsAt" | "priority"
>;

interface Entry {
  readonly id: string;
  readonly document: Conditions;
}

export type LobbyVisitor =
  | { readonly kind: "guest" }
  /** Without a level, nobody could read it. */
  | { readonly kind: "player"; readonly level: number | undefined };

// [impl:lobby-content/fr-002#1]
/** The entries for a visitor at an instant, in the order in which they are shown. */
export function selectContent<Candidate extends Entry>(
  entries: readonly Candidate[],
  visitor: LobbyVisitor,
  instant: Date,
): Candidate[] {
  return entries
    .filter(({ document }) => isMeantFor(document, visitor) && isInTime(document, instant))
    .toSorted(compareEntries);
}

function isMeantFor({ audience, levels }: Conditions, visitor: LobbyVisitor): boolean {
  if (audience === "guests") return visitor.kind === "guest";
  if (audience === "players" && visitor.kind === "guest") return false;
  if (levels === null) return true;
  const level = visitor.kind === "player" ? visitor.level : undefined;
  return level !== undefined && level >= levels.from && level <= levels.to;
}

function isInTime({ startsAt, endsAt }: Conditions, instant: Date): boolean {
  const now = instant.getTime();
  return (
    (startsAt === null || Date.parse(startsAt) <= now) &&
    (endsAt === null || now < Date.parse(endsAt))
  );
}

// [impl:lobby-content/fr-003#1]
function compareEntries(one: Entry, other: Entry): number {
  return (
    other.document.priority - one.document.priority ||
    countLevels(one.document) - countLevels(other.document) ||
    compareStarts(one.document, other.document) ||
    (one.id < other.id ? -1 : 1)
  );
}

const countLevels = ({ levels }: Conditions): number =>
  levels === null ? MAX_LEVEL : levels.to - levels.from + 1;

/** The later start first. No start is the earliest one. */
function compareStarts(one: Conditions, other: Conditions): number {
  const [start, otherStart] = [one.startsAt, other.startsAt].map((value) =>
    value === null ? Number.MIN_SAFE_INTEGER : Date.parse(value),
  );
  return (otherStart ?? 0) - (start ?? 0);
}
