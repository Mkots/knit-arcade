import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { ExchangeOptions } from "./dependencies.ts";
import { createExchangeRoutes } from "./routes.ts";

export type { ExchangeOptions } from "./dependencies.ts";
export { exchangeParticipant } from "./participant.ts";

/** The one-way exchange of stitches into beads. */
export function createExchange(options: ExchangeOptions): {
  readonly routes: Hono<ApiEnvironment>;
} {
  return { routes: createExchangeRoutes(options) };
}
