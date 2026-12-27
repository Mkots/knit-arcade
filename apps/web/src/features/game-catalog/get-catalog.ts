import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { offeredLanguages } from "../language/languages.ts";
import { loadGame, loadGames } from "./load-catalog.server.ts";

const languageSchema = z.enum(offeredLanguages(true));

export const getGames = createServerFn({ method: "GET" })
  .validator(languageSchema)
  .handler(({ data: language }) => loadGames(language));

export const getGameDetails = createServerFn({ method: "GET" })
  .validator(z.object({ gameId: z.string().max(100), language: languageSchema }))
  .handler(({ data: { gameId, language } }) => loadGame(gameId, language));
