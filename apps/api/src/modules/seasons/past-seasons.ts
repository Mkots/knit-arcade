import { type SeasonDocument, seasonDocumentSchema } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

const PAGE_SIZE = 12;

interface PastSeason {
  readonly seasonId: string;
  readonly name: SeasonDocument["name"] | null;
  readonly level: number;
  readonly xp: number;
  readonly place: number | null;
}

interface PastSeasons {
  readonly seasons: readonly PastSeason[];
  /** The last season of this page, if older ones follow. */
  readonly nextBefore: string | null;
}

/** The finalized seasons in which a player had XP, newest first. */
export async function readPastSeasons(
  database: Database,
  accountId: string,
  before: string | undefined,
): Promise<PastSeasons> {
  let query = database
    .selectFrom("platform.season_result as result")
    .innerJoin("platform.season as season", "season.id", "result.season_id")
    .leftJoin("platform.season_definition as definition", "definition.season_id", "season.id")
    .select(["season.id", "definition.name", "result.level", "result.xp", "result.place"])
    .where("result.account_id", "=", accountId)
    .where("season.finalized_at", "is not", null)
    .orderBy("result.season_id", "desc")
    .limit(PAGE_SIZE + 1);
  if (before !== undefined) query = query.where("result.season_id", "<", before);
  const rows = await query.execute();
  const seasons = rows.slice(0, PAGE_SIZE).map(({ id, name, level, xp, place }) => ({
    seasonId: id,
    name: name === null ? null : seasonDocumentSchema.shape.name.parse(name),
    level,
    xp,
    place,
  }));
  const last = seasons.at(-1);
  return {
    seasons,
    nextBefore: rows.length > PAGE_SIZE && last !== undefined ? last.seasonId : null,
  };
}
