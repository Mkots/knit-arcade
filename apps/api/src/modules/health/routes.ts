import type { Liveness } from "@knit-arcade/contracts";
import { Hono } from "hono";

import { checkReadiness, type Probes } from "./readiness.ts";
import { checkServing } from "./serving.ts";

export function createHealthRoutes(probes: Probes): Hono {
  const routes = new Hono();

  // [impl:engineering-foundation/fr-004#1]
  routes.get("/live", (context) => context.json({ status: "alive" } satisfies Liveness));

  routes.get("/ready", async (context) => {
    const readiness = await checkReadiness(probes);
    return context.json(readiness, readiness.status === "ready" ? 200 : 503);
  });

  routes.get("/serving", async (context) => {
    const serving = await checkServing(probes.database);
    return context.json(serving, serving.status === "serving" ? 200 : 503);
  });

  return routes;
}
