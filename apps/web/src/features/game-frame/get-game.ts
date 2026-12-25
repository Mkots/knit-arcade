import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import { findGame } from "./find-game.server.ts";

export const getGame = createServerFn({ method: "GET" })
  .validator(z.string())
  .handler(({ data: id }) => findGame(id, readWebConfig()));
