import {
  type TournamentDocument,
  tournamentDocumentSchema,
  type TournamentKind,
} from "@knit-arcade/contracts";
import { z } from "zod";

import { documentRule } from "../administration/index.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MONDAY = 1;

/** How long a window lasts, and whether it may begin at an instant. */
interface WindowRule {
  readonly minMs: number;
  readonly maxMs: number;
  readonly mayStart: (startsAt: Date) => boolean;
  readonly start: string;
  readonly length: string;
}

const isMidnight = (instant: Date): boolean => instant.getTime() % DAY_MS === 0;

const WINDOWS: Readonly<Record<TournamentKind, WindowRule>> = {
  daily: {
    minMs: DAY_MS,
    maxMs: DAY_MS,
    mayStart: isMidnight,
    start: "A daily tournament starts at 00:00 UTC",
    length: "A daily tournament lasts exactly one day",
  },
  weekly: {
    minMs: 7 * DAY_MS,
    maxMs: 7 * DAY_MS,
    mayStart: (startsAt) => isMidnight(startsAt) && startsAt.getUTCDay() === MONDAY,
    start: "A weekly tournament starts on a Monday at 00:00 UTC",
    length: "A weekly tournament lasts exactly seven days",
  },
  free: {
    minMs: HOUR_MS,
    maxMs: 14 * DAY_MS,
    mayStart: () => true,
    start: "",
    length: "A free tournament lasts between 1 hour and 14 days",
  },
};

const { kind, startsAt, endsAt } = tournamentDocumentSchema.shape;

/** One rule for each kind, so that its message says what is right. */
// [impl:tournaments/fr-002#1]
const windowRules = kind.options.flatMap((name) => {
  const { minMs, maxMs, mayStart, start, length } = WINDOWS[name];
  return [
    documentRule(
      z.object({ kind: z.literal(name), startsAt }),
      (document) => mayStart(new Date(document.startsAt)),
      { path: ["startsAt"], code: "wrong_length", message: start },
    ),
    documentRule(
      z.object({ kind: z.literal(name), startsAt, endsAt }),
      (document) => {
        const lasts = Date.parse(document.endsAt) - Date.parse(document.startsAt);
        return minMs <= lasts && lasts <= maxMs;
      },
      { path: ["endsAt"], code: "wrong_length", message: length },
    ),
  ];
});

/** Everything that a tournament has to follow by itself. No broken rule hides another one. */
// [impl:tournaments/fr-001#1]
export const tournamentDefinitionSchema: z.ZodType<TournamentDocument> = windowRules.reduce(
  (schema, rule) => schema.refine(...rule),
  tournamentDocumentSchema,
);
