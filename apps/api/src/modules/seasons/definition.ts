import {
  DEFAULT_THEME,
  type SeasonDocument,
  seasonDocumentSchema,
  type SeasonTheme,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { DefinitionKind } from "../administration/index.ts";
import { boundsOf, seasonOf } from "./calendar.ts";
import { checkDefinition, isTrackFixed, type LevelTracks } from "./check-definition.ts";
import { describeSeason, ensureSeasons } from "./ensure-seasons.ts";

const {
  name: nameSchema,
  description: descriptionSchema,
  theme: themeSchema,
} = seasonDocumentSchema.shape;

interface SeasonDefinition {
  /** The texts in every language. Without a name, the season is called after its month. */
  readonly name: SeasonDocument["name"] | null;
  readonly description: SeasonDocument["description"];
  readonly theme: SeasonTheme;
  /** `null` stands for the default track. */
  readonly levelTrackId: string | null;
}

/** What applies to a season for which nothing was published. */
// [impl:seasons/fr-017#1]
const DEFAULTS: SeasonDefinition = {
  name: null,
  description: null,
  theme: DEFAULT_THEME,
  levelTrackId: null,
};

export async function definitionOf(tx: Transaction, seasonId: string): Promise<SeasonDefinition> {
  const row = await tx
    .selectFrom("platform.season_definition")
    .select(["name", "description", "theme", "level_track_id"])
    .where("season_id", "=", seasonId)
    .executeTakeFirst();
  if (row === undefined) return DEFAULTS;
  return {
    name: nameSchema.parse(row.name),
    description: descriptionSchema.parse(row.description),
    theme: themeSchema.parse(row.theme),
    levelTrackId: row.level_track_id,
  };
}

interface RunningSeason extends SeasonDefinition {
  readonly id: string;
  readonly startsAt: Date;
  /** Excluded. */
  readonly endsAt: Date;
}

/** The season of this instant. It follows from the calendar, so it is there whatever happened to the season before. */
export async function runningSeason(tx: Transaction, instant: Date): Promise<RunningSeason> {
  const id = seasonOf(instant);
  return { id, ...boundsOf(id), ...(await definitionOf(tx, id)) };
}

/** Whether a season relies on this track, so that it must not change any more. */
export async function levelTrackInUse(
  tx: Transaction,
  trackId: string,
  now: Date,
): Promise<boolean> {
  const seasons = await tx
    .selectFrom("platform.season_definition as definition")
    .innerJoin("platform.season as season", "season.id", "definition.season_id")
    .select("season.starts_at")
    .where("definition.level_track_id", "=", trackId)
    // XP of a season can still arrive until its results are final.
    .where("season.finalized_at", "is", null)
    .execute();
  return seasons.some((season) => isTrackFixed(season.starts_at, now));
}

interface KindOptions {
  readonly clock: () => Date;
  readonly levelTracks: LevelTracks;
}

/** Lets administrators give a season its character. */
// [impl:seasons/fr-016#1]
export function createSeasonKind({
  clock,
  levelTracks,
}: KindOptions): DefinitionKind<SeasonDocument> {
  return {
    kind: "season",
    schema: seasonDocumentSchema,
    withdrawable: false,
    applyDefinition: async (tx, { id, version, document }) => {
      if (document === null) throw new Error("A definition of a season cannot be withdrawn");
      const { seasonId, name, description, theme, levelTrackId } = document;
      const season = await lockSeason(tx, seasonId, clock());
      const now = clock();
      const reasons = checkDefinition(document, {
        now,
        documentId: id,
        season,
        previousSeasonId: await findSeasonOf(tx, id),
        inForce: await findInForce(tx, seasonId),
        isTrackKnown: levelTrackId === null || (await levelTracks.exists(tx, levelTrackId)),
      });
      if (reasons.length > 0) return { status: "refused", reasons };

      const row = {
        version,
        name: JSON.stringify(name),
        description: description && JSON.stringify(description),
        theme,
        level_track_id: levelTrackId,
        accepted_at: now,
      };
      await tx
        .insertInto("platform.season_definition")
        .values({ season_id: seasonId, document_id: id, ...row })
        .onConflict((conflict) => conflict.column("season_id").doUpdateSet(row))
        .execute();
      return { status: "accepted" };
    },
  };
}

/** Two definitions of one season wait for each other, and for its finalization. */
async function lockSeason(tx: Transaction, seasonId: string, now: Date) {
  await ensureSeasons(tx, now);
  const first = await tx
    .selectFrom("platform.season")
    .select((query) => query.fn.min("id").as("id"))
    .executeTakeFirstOrThrow();
  // The platform did not exist yet, so nothing about this month can change any more.
  if (seasonId < first.id) return { ...boundsOf(seasonId), isFinalized: true };
  await tx
    .insertInto("platform.season")
    .values(describeSeason(seasonId))
    .onConflict((conflict) => conflict.doNothing())
    .execute();
  const season = await tx
    .selectFrom("platform.season")
    .select(["starts_at", "finalized_at"])
    .where("id", "=", seasonId)
    .forNoKeyUpdate()
    .executeTakeFirstOrThrow();
  return { startsAt: season.starts_at, isFinalized: season.finalized_at !== null };
}

async function findSeasonOf(tx: Transaction, documentId: string): Promise<string | undefined> {
  const row = await tx
    .selectFrom("platform.season_definition")
    .select("season_id")
    .where("document_id", "=", documentId)
    .executeTakeFirst();
  return row?.season_id;
}

async function findInForce(tx: Transaction, seasonId: string) {
  const row = await tx
    .selectFrom("platform.season_definition")
    .select(["document_id", "level_track_id"])
    .where("season_id", "=", seasonId)
    .executeTakeFirst();
  return row && { documentId: row.document_id, levelTrackId: row.level_track_id };
}
