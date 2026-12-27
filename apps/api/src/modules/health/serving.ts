import type { Serving } from "@knit-arcade/contracts";

import { type Probe, probeState } from "./readiness.ts";

/** Shorter than the patience of the check of the container. */
const TIMEOUT_MS = 3000;

/** Decides about the container of the API, so it only asks what the API cannot replace. */
export async function checkServing(database: Probe): Promise<Serving> {
  const state = await probeState(database, TIMEOUT_MS);
  return {
    status: state === "up" ? "serving" : "unavailable",
    dependencies: { database: state },
  };
}
