import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { cosmeticSchema } from "./player-profile.ts";
import { localizedText, optionalField, pictureSchema } from "./publications.ts";

// Tournaments as the browser and the CMS see them. See specs/021-tournaments/contracts/http-api.md and data-model.md.

const instantSchema = z.iso.datetime({ precision: 3 });
const beads = z.int().nonnegative();

const MAX_GAMES = 3;

/** Settled paid sessions that a player needs before the first entry. */
export const SESSIONS_BEFORE_ENTRY = 5;
/** With fewer ranked participants, a tournament is cancelled. */
export const MIN_RANKED = 3;
/** Places that the page of a tournament shows. */
export const SHOWN_PLACES = 100;

export const tournamentKindSchema = z.enum(["daily", "weekly", "free"]);
export const entryBeadsSchema = z.union([z.literal(50), z.literal(100), z.literal(200)]);

const tournamentPicture = pictureSchema({ maxAlt: 200 });

/** What an administrator publishes about a tournament. The platform also checks the window against the kind and the clock. */
export const tournamentDocumentSchema = z.strictObject({
  name: localizedText({ max: 40 }),
  description: optionalField(localizedText({ max: 1000 })),
  picture: optionalField(
    tournamentPicture.extend({ bytes: tournamentPicture.shape.bytes.max(300_000) }),
  ),
  kind: tournamentKindSchema,
  gameIds: z
    .array(z.string().min(1).max(40))
    .min(1)
    // Not with `max`, which would keep all other broken rules of the document from being named.
    .superRefine((gameIds, context) => {
      if (gameIds.length > MAX_GAMES) {
        context.addIssue({
          code: "too_big",
          origin: "array",
          maximum: MAX_GAMES,
          inclusive: true,
          message: `At most ${MAX_GAMES} games`,
          input: gameIds,
        });
      }
      for (const [index, gameId] of gameIds.entries()) {
        if (gameIds.indexOf(gameId) === index) continue;
        context.addIssue({
          code: "custom",
          path: [index],
          message: "Is in the list already",
          params: { code: "duplicate_game" },
        });
      }
    }),
  startsAt: instantSchema,
  /** Not a part of the window. */
  endsAt: instantSchema,
  entryBeads: entryBeadsSchema,
});

export const tournamentStateSchema = z.enum([
  "scheduled",
  "running",
  "closing",
  "finalized",
  "cancelled",
]);

/** What a list can be asked for. The ended ones are finalized or cancelled. */
export const tournamentListStateSchema = z.enum(["scheduled", "running", "closing", "ended"]);

export const tournamentQuerySchema = z.object({
  state: tournamentListStateSchema,
  gameId: z.string().min(1).max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(200).optional(),
});

export const tournamentSummarySchema = z.object({
  id: z.uuid(),
  kind: tournamentKindSchema,
  state: tournamentStateSchema,
  name: z.string(),
  description: z.string().nullable(),
  picture: publicPictureSchema.nullable(),
  games: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        /** Whether it can be started now. */
        offered: z.boolean(),
      }),
    )
    .min(1)
    .max(3),
  startsAt: instantSchema,
  endsAt: instantSchema,
  entryBeads: beads,
  /** All entries, or 0 after they were returned. */
  poolBeads: beads,
  participants: z.int().nonnegative(),
  /** For the pool of this moment, or null without enough entries. */
  prizes: z.tuple([beads, beads, beads]).nullable(),
  /** Null for a guest. */
  entered: z.boolean().nullable(),
});

/** The answer of `GET /v1/tournaments`. */
export const tournamentListSchema = z.object({
  tournaments: z.array(tournamentSummarySchema),
  nextCursor: z.string().nullable(),
});

const resultSchema = z.object({
  score: z.int().nonnegative(),
  attempts: z.int().nonnegative(),
  /** Null while it is provisional. */
  prizeBeads: beads.nullable(),
});

const standingSchema = resultSchema.extend({
  place: z.int().positive(),
  /** Null for somebody who cannot be shown any more. */
  player: z
    .object({
      nickname: z.string(),
      avatar: cosmeticSchema.nullable(),
      frame: cosmeticSchema.nullable(),
    })
    .nullable(),
  /** Whether it is the player who asks. */
  isOwn: z.boolean(),
});

/** Why a player cannot enter now. These are codes of the entry itself. */
export const entryObstacleSchema = z.enum([
  "tournament_not_running",
  "part_closed",
  "not_enough_sessions",
  "insufficient_balance",
]);

/** The answer of `GET /v1/tournaments/{id}`. */
export const tournamentSchema = tournamentSummarySchema.extend({
  /** The time of the platform when it answered. A countdown starts from it, because the clock of a device may be wrong. */
  now: instantSchema,
  cancelReason: z.enum(["too_few_participants", "administrator"]).nullable(),
  /** Null before the start and after it was cancelled. */
  standings: z
    .object({ provisional: z.boolean(), places: z.array(standingSchema).max(SHOWN_PLACES) })
    .nullable(),
  /** Null for a guest, and without an entry. */
  mine: resultSchema
    .extend({
      enteredAt: instantSchema,
      paidBeads: beads,
      /** The entry was returned, because the tournament was cancelled. */
      returned: z.boolean(),
      place: z.int().positive().nullable(),
    })
    .nullable(),
  /** Null for a guest. With an entry, nothing is allowed any more, and there is no reason. */
  eligibility: z
    .object({
      allowed: z.boolean(),
      reason: entryObstacleSchema.nullable(),
      missingSessions: z.int().nonnegative(),
    })
    .nullable(),
});

/** The body of `POST /v1/tournaments/{id}/entry`: the price that the player saw. */
export const tournamentEntryRequestSchema = z.object({ confirmedEntryBeads: z.int().positive() });

/** The answer to an entry. After a repetition, the balance is the present one. */
export const tournamentEntrySchema = z.object({
  tournamentId: z.uuid(),
  enteredAt: instantSchema,
  paidBeads: beads,
  balanceBeads: beads,
});

/** `details` of `not_enough_sessions`. */
export const missingSessionsDetailsSchema = z.object({ missingSessions: z.int().positive() });

/** What a settled attempt leaves in `effects.tournament` of its session. */
export const tournamentEffectSchema = z.object({
  tournamentId: z.uuid(),
  performance: z.int().min(0).max(1000),
});

export type TournamentDocument = z.infer<typeof tournamentDocumentSchema>;
export type TournamentKind = z.infer<typeof tournamentKindSchema>;
export type TournamentState = z.infer<typeof tournamentStateSchema>;
export type TournamentListState = z.infer<typeof tournamentListStateSchema>;
export type TournamentQuery = z.infer<typeof tournamentQuerySchema>;
export type TournamentSummary = z.infer<typeof tournamentSummarySchema>;
export type TournamentList = z.infer<typeof tournamentListSchema>;
export type Tournament = z.infer<typeof tournamentSchema>;
export type TournamentStanding = z.infer<typeof standingSchema>;
export type EntryObstacle = z.infer<typeof entryObstacleSchema>;
export type TournamentEntry = z.infer<typeof tournamentEntrySchema>;
export type TournamentEffect = z.infer<typeof tournamentEffectSchema>;
