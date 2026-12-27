import type { Reason, SeasonDocument } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

const LOCK_BEFORE_START_MS = 60_000;

/** The tracks that a definition may name. The module of the progression knows them. */
export interface LevelTracks {
  exists(tx: Transaction, trackId: string): Promise<boolean>;
}

interface Circumstances {
  /** After the row of the season was locked. */
  readonly now: Date;
  readonly documentId: string;
  readonly season: { readonly startsAt: Date; readonly isFinalized: boolean };
  /** The season of the version of this document that is in force. */
  readonly previousSeasonId: string | undefined;
  /** What is in force for the season, from whichever document. */
  readonly inForce:
    | { readonly documentId: string; readonly levelTrackId: string | null }
    | undefined;
  readonly isTrackKnown: boolean;
}

/** Everything that the form of the document cannot show. */
// [impl:seasons/fr-015#1]
export function checkDefinition(
  { seasonId, levelTrackId }: SeasonDocument,
  { now, documentId, season, previousSeasonId, inForce, isTrackKnown }: Circumstances,
): Reason[] {
  const reasons: Reason[] = [];
  const refuse = (field: keyof SeasonDocument, code: string, message: string): void => {
    reasons.push({ field, code, message });
  };
  if (inForce !== undefined && inForce.documentId !== documentId) {
    refuse("seasonId", "not_unique", `Another document defines ${seasonId}`);
  }
  if (previousSeasonId !== undefined && previousSeasonId !== seasonId) {
    refuse("seasonId", "not_changeable", `This document belongs to ${previousSeasonId}`);
  }
  if (season.isFinalized) {
    refuse("seasonId", "season_finalized", `The results of ${seasonId} are final`);
  }
  if (!isTrackKnown) {
    refuse("levelTrackId", "unknown_reference", "The platform has no such level track");
  }
  if (levelTrackId !== (inForce?.levelTrackId ?? null) && isTrackFixed(season.startsAt, now)) {
    const since = new Date(season.startsAt.getTime() - LOCK_BEFORE_START_MS).toISOString();
    refuse(
      "levelTrackId",
      "level_track_fixed",
      `The level track of ${seasonId} is fixed since ${since}`,
    );
  }
  return reasons;
}

/** A track changes for the last time 1 minute before its season, so that no change is under way when the first XP is awarded. */
export function isTrackFixed(startsAt: Date, now: Date): boolean {
  return startsAt.getTime() - now.getTime() < LOCK_BEFORE_START_MS;
}
