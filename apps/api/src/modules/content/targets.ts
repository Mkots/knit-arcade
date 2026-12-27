import type { Target } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

import type { GameTitle } from "../game-catalog/index.ts";

/** What the owners of the targets know about them. */
export interface TargetSources {
  readonly gameTitles: (
    tx: Database,
    gameIds: readonly string[],
  ) => Promise<ReadonlyMap<string, Pick<GameTitle, "offered">>>;
  /** Which of these tournaments are scheduled or running. */
  readonly openTournaments: (
    tx: Database,
    tournamentIds: readonly string[],
  ) => Promise<ReadonlySet<string>>;
}

/** The place of a target in the web application, and whether visitors find something there. */
interface Destination {
  readonly path: string;
  readonly isPublic: boolean;
}

export type FindDestination = (target: Target) => Destination | undefined;

/** Looks up all targets with one question for each kind. An unknown page has no destination, because nobody knows its address. */
// [impl:lobby-content/fr-006#1]
export async function findDestinations(
  tx: Database,
  { gameTitles, openTournaments }: TargetSources,
  targets: readonly Target[],
): Promise<FindDestination> {
  const idsOf = (kind: Target["kind"]) => [
    ...new Set(targets.filter((target) => target.kind === kind).map(({ id }) => id)),
  ];
  // One after the other, because a transaction has one connection.
  const games = await gameTitles(tx, idsOf("game"));
  const tournaments = await openTournaments(tx, idsOf("tournament"));
  const pages = await readPages(tx, idsOf("page"));
  return ({ kind, id }) => {
    switch (kind) {
      case "game":
        return { path: `/games/${id}`, isPublic: games.get(id)?.offered === true };
      case "tournament":
        return { path: `/tournaments/${id}`, isPublic: tournaments.has(id) };
      case "page":
        return pages.get(id);
      case "place":
        return { path: `/${id}`, isPublic: true };
    }
  };
}

async function readPages(
  tx: Database,
  ids: readonly string[],
): Promise<ReadonlyMap<string, Destination>> {
  if (ids.length === 0) return new Map();
  const rows = await tx
    .selectFrom("platform.content_entry")
    .select(["id", "slug", "state"])
    .where("kind", "=", "page")
    .where("id", "in", ids)
    .execute();
  return new Map(
    rows.map(({ id, slug, state }) => [
      id,
      { path: `/pages/${slug}`, isPublic: state === "published" },
    ]),
  );
}
