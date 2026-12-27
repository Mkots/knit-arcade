import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { readDefinitionsConfig } from "./config.ts";
import { type DefinitionKind, settingsKind } from "./modules/administration/index.ts";
import { createCalendarKind } from "./modules/daily-rewards/index.ts";
import { createGameCatalog } from "./modules/game-catalog/index.ts";
import { createItemKind } from "./modules/shop/index.ts";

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
  const kinds: readonly DefinitionKind[] = [
    settingsKind,
    createItemKind({ clock, logger }),
    createCalendarKind({ clock }),
    ...gameCatalog.kinds,
  ];
  return { gameCatalog, kinds };
}
