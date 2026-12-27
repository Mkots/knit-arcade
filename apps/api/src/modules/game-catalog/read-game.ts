import {
  type GameAnswer,
  gameCategoryDocumentSchema,
  type GameDetails,
  type GameDocument,
  gameDocumentSchema,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

import { createPictures, type Locale } from "../../pictures.ts";
import { isOffered } from "./offered.ts";
import { toManifest } from "./playable-game.ts";
import type { Presentation } from "./read-catalog.ts";

/** One game for its page. Nothing about a game that was never published, so that a planned one stays unknown. */
// [impl:game-catalog/fr-012#1]
export async function readGame(
  database: Database,
  { gameId, locale }: { readonly gameId: string; readonly locale: Locale },
  presentation: Presentation,
): Promise<GameAnswer | undefined> {
  const row = await database
    .selectFrom("platform.game as game")
    .innerJoin("platform.game_category as category", "category.id", "game.category_id")
    .select([
      "game.version",
      "game.state",
      "game.definition",
      "game.accepted_at",
      "category.definition as category",
    ])
    .where("game.id", "=", gameId)
    .where("game.first_published_at", "is not", null)
    .executeTakeFirst();
  if (row === undefined) return undefined;

  const document = gameDocumentSchema.parse(row.definition);
  if (!isOffered(row.state, document.entryUrl, presentation.origins)) {
    return { status: "withdrawn", game: { id: gameId, title: document.title[locale] } };
  }
  const { categoryId, name } = gameCategoryDocumentSchema.parse(row.category);
  return {
    status: "offered",
    game: {
      ...describeGame(document, locale, presentation.mediaUrl),
      version: row.version,
      category: { id: categoryId, name: name[locale] },
      updatedAt: row.accepted_at.toISOString(),
    },
  };
}

function describeGame(
  document: GameDocument,
  locale: Locale,
  mediaUrl: string,
): Omit<GameDetails, "version" | "category" | "updatedAt"> {
  const showPicture = createPictures(mediaUrl, locale);
  return {
    id: document.gameId,
    title: document.title[locale],
    shortDescription: document.shortDescription[locale],
    description: document.description[locale],
    controls: document.controls[locale],
    cover: {
      landscape: showPicture(document.cover.landscape),
      square: showPicture(document.cover.square),
    },
    screenshots: document.screenshots.map(showPicture),
    inputs: document.inputs,
    manifest: toManifest(document, locale),
  };
}
