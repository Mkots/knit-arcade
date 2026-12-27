import { randomBytes } from "node:crypto";

import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { readDefinitionsConfig } from "./config.ts";
import { type DefinitionKind, settingsKind } from "./modules/administration/index.ts";
import { createContent } from "./modules/content/index.ts";
import { createCalendarKind } from "./modules/daily-rewards/index.ts";
import { createGameCatalog } from "./modules/game-catalog/index.ts";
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
    // Progression (011) brings `levelOf`. Without XP, every player has the first level.
    readLevel: () => Promise.resolve(1),
    runningSeason,
  });
  const kinds: readonly DefinitionKind[] = [
    settingsKind,
    createItemKind({ clock, logger }),
    createCalendarKind({ clock }),
    createTournamentKind({ clock, publishedGames: (tx) => gameCatalog.publishedGames(tx) }),
    ...gameCatalog.kinds,
    ...content.kinds,
  ];
  return { gameCatalog, content, runningSeason, kinds };
}

/** Seasons (026) bring this function, with the name and the theme of a definition. */
const runningSeason = (_tx: Transaction, instant: Date) => Promise.resolve(describeMonth(instant));

/** A season without a definition: the calendar month in UTC. */
function describeMonth(instant: Date) {
  return {
    id: instant.toISOString().slice(0, "2027-01".length),
    name: null,
    theme: "classic",
    endsAt: new Date(Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth() + 1)),
  };
}
