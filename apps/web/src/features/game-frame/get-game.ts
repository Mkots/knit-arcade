import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import { loadGame } from "../game-catalog/load-catalog.server.ts";
import { offeredLanguages } from "../language/languages.ts";
import { findGame } from "./find-game.server.ts";

export const getGame = createServerFn({ method: "GET" })
  .validator(z.object({ gameId: z.string(), language: z.enum(offeredLanguages(true)) }))
  .handler(({ data: { gameId, language } }) =>
    findGame(gameId, { ...readWebConfig(), askCatalog: (id) => loadGame(id, language) }),
  );
