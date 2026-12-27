import { type Boosters, boostersSchema, calendarSchema } from "@knit-arcade/contracts";
import type { z } from "zod";

import { askForPlayer } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";
import type { InitialRewards } from "./calendar-queries.ts";

const TIMEOUT_MS = 1000;

/** The rewards of the player of the page that is being rendered. A page never waits long, and the browser asks for what is missing. */
export async function readRewardsOnServer(language: Language): Promise<InitialRewards> {
  const [calendar, boosters] = await Promise.all([
    read(`/calendar?locale=${language}`, calendarSchema),
    readBoostersOnServer(),
  ]);
  return { calendar, boosters };
}

/** The boosters alone, for the header of every page. */
export const readBoostersOnServer = (): Promise<Boosters | undefined> =>
  read("/boosters", boostersSchema);

async function read<Schema extends z.ZodType>(
  path: `/${string}`,
  schema: Schema,
): Promise<z.output<Schema> | undefined> {
  try {
    return await askForPlayer(path, { schema, timeoutMs: TIMEOUT_MS });
  } catch {
    return undefined;
  }
}
