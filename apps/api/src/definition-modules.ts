import { randomBytes } from "node:crypto";

import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { readDefinitionsConfig } from "./config.ts";
import { createAchievementKind } from "./modules/achievements/index.ts";
import { type DefinitionKind, settingsKind } from "./modules/administration/index.ts";
import { createContent } from "./modules/content/index.ts";
import { createQuestTemplateKind } from "./modules/daily-quests/index.ts";
import { createCalendarKind } from "./modules/daily-rewards/index.ts";
import { createGameCatalog } from "./modules/game-catalog/index.ts";
import { createLevelTrackKind, levelOf, levelTracks } from "./modules/progression/index.ts";
import { createSeasonKind, runningSeason, seasonOf } from "./modules/seasons/index.ts";
import { createItemKind } from "./modules/shop/index.ts";
import { createTournamentKind, openTournaments } from "./modules/tournaments/index.ts";

interface DefinitionModulesOptions {
  readonly database: Database;
  readonly logger: Logger;
  readonly clock: () => Date;
  readonly config: Omit<ReturnType<typeof readDefinitionsConfig>, "databaseUrl">;
}

/**
 * The modules that accept definitions. The server and the command that applies definitions both start here, so a kind that a
 * module adds to the list reaches both.
 */
export function createDefinitionModules({
  database,
  logger,
  clock,
  config,
}: DefinitionModulesOptions) {
  const gameCatalog = createGameCatalog({
    database,
    logger,
    clock,
    origins: { trusted: config.trustedGameOrigins, platform: config.webOrigin },
    mediaUrl: config.mediaUrl,
  });
  const content = createContent({
    database,
    logger,
    clock,
    random: randomBytes,
    webOrigin: config.webOrigin,
    mediaUrl: config.mediaUrl,
    gameTitles: gameCatalog.gameTitles,
    openTournaments: (tx, tournamentIds) => openTournaments(tx, tournamentIds, clock()),
    readLevel: (tx, accountId, instant) => levelOf(tx, accountId, seasonOf(instant)),
    runningSeason,
  });
  const kinds: readonly DefinitionKind[] = [
    settingsKind,
    createItemKind({ clock, logger }),
    createCalendarKind({ clock }),
    createTournamentKind({ clock, publishedGames: (tx) => gameCatalog.publishedGames(tx) }),
    createLevelTrackKind({ clock }),
    createQuestTemplateKind({ clock }),
    createSeasonKind({ clock, levelTracks }),
    ...gameCatalog.kinds,
    createAchievementKind({ clock, logger, games: gameCatalog }),
    ...content.kinds,
  ];
  return { gameCatalog, content, runningSeason, kinds };
}
