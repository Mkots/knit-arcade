import {
  type GameDocument,
  gameCategoryDocumentSchema,
  gameDocumentSchema,
  type GameList,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

import { createPictures, type Locale } from "../../pictures.ts";
import { type GameOrigins, type GameState, isOffered } from "./offered.ts";

type LocalizedText = GameDocument["title"];

/** What decides how a game looks from outside. */
export interface Presentation {
  readonly origins: GameOrigins;
  /** The public address in front of the path of a picture. */
  readonly mediaUrl: string;
}

export interface PublishedGame {
  readonly id: string;
  readonly title: LocalizedText;
  readonly categoryId: string;
}

export interface GameTitle {
  readonly title: LocalizedText;
  readonly state: GameState;
  readonly capabilities: readonly string[];
  /** Whether visitors can find and start it now. */
  readonly offered: boolean;
}

/** All games that visitors can find, with the categories that have one of them. */
// [impl:game-catalog/fr-009#1]
export async function readCatalog(
  database: Database,
  locale: Locale,
  { origins, mediaUrl }: Presentation,
): Promise<GameList> {
  const [games, categories] = await Promise.all([
    readOffered(database, origins),
    readCategories(database, locale),
  ]);
  const byText = new Intl.Collator(locale).compare;
  const showPicture = createPictures(mediaUrl, locale);
  const used = new Set(games.map(({ document }) => document.categoryId));
  return {
    categories: categories
      .filter(({ id }) => used.has(id))
      .toSorted(
        (one, other) =>
          one.position - other.position ||
          byText(one.name, other.name) ||
          compareIdentifiers(one.id, other.id),
      )
      .map(({ id, name }) => ({ id, name })),
    games: games
      .toSorted(
        ({ document: one }, { document: other }) =>
          one.position - other.position ||
          byText(one.title[locale], other.title[locale]) ||
          compareIdentifiers(one.gameId, other.gameId),
      )
      .map(({ document, acceptedAt }) => ({
        id: document.gameId,
        title: document.title[locale],
        shortDescription: document.shortDescription[locale],
        categoryId: document.categoryId,
        cover: {
          landscape: showPicture(document.cover.landscape),
          square: showPicture(document.cover.square),
        },
        updatedAt: acceptedAt.toISOString(),
      })),
  };
}

/** For quests, achievements and tournaments, which choose among the games on offer. */
export async function readPublishedGames(
  database: Database,
  origins: GameOrigins,
): Promise<PublishedGame[]> {
  const games = await readOffered(database, origins);
  return games.map(({ document: { gameId, title, categoryId } }) => ({
    id: gameId,
    title,
    categoryId,
  }));
}

export async function hasGame(database: Database, gameId: string): Promise<boolean> {
  const row = await database
    .selectFrom("platform.game")
    .select("id")
    .where("id", "=", gameId)
    // Not one that was only imported from the file.
    .where("version", ">", 0)
    .executeTakeFirst();
  return row !== undefined;
}

/** The names of games that players know, by their identifier. One that was never published is missing, like an unknown one. */
export async function readGameTitles(
  database: Database,
  gameIds: readonly string[],
  origins: GameOrigins,
): Promise<ReadonlyMap<string, GameTitle>> {
  if (gameIds.length === 0) return new Map();
  const rows = await database
    .selectFrom("platform.game")
    .select(["id", "definition"])
    .where("id", "in", gameIds)
    .where("first_published_at", "is not", null)
    .execute();
  return new Map(
    rows.map(({ id, definition }) => {
      const { title, state, capabilities, entryUrl } = gameDocumentSchema.parse(definition);
      return [id, { title, state, capabilities, offered: isOffered(state, entryUrl, origins) }];
    }),
  );
}

/** Published games that nobody sees, because the operator does not trust their origin any more. */
export async function findUntrustedGames(
  database: Database,
  origins: GameOrigins,
): Promise<string[]> {
  const games = await readPublished(database);
  return games
    .map(({ document }) => document)
    .filter(({ state, entryUrl }) => !isOffered(state, entryUrl, origins))
    .map(({ gameId }) => gameId);
}

async function readOffered(database: Database, origins: GameOrigins) {
  const games = await readPublished(database);
  return games.filter(({ document: { state, entryUrl } }) => isOffered(state, entryUrl, origins));
}

async function readPublished(database: Database) {
  const rows = await database
    .selectFrom("platform.game")
    .select(["definition", "accepted_at"])
    .where("state", "=", "published")
    .orderBy("position")
    .orderBy("id")
    .execute();
  return rows.map(({ definition, accepted_at: acceptedAt }) => ({
    document: gameDocumentSchema.parse(definition),
    acceptedAt,
  }));
}

async function readCategories(database: Database, locale: Locale) {
  const rows = await database.selectFrom("platform.game_category").select("definition").execute();
  return rows.map(({ definition }) => {
    const { categoryId, name, position } = gameCategoryDocumentSchema.parse(definition);
    return { id: categoryId, name: name[locale], position };
  });
}

/** Without the rules of a language, so that the order is the same for everybody. */
function compareIdentifiers(one: string, other: string): number {
  if (one === other) return 0;
  return one < other ? -1 : 1;
}
