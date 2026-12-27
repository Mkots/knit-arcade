import type { Loyalty, LoyaltyGrants } from "@knit-arcade/contracts";
import { Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { requirePlayer } from "../../requests.ts";
import type { LoyaltyOptions } from "./dependencies.ts";
import { readGrants } from "./list.ts";
import { readOverview } from "./overview.ts";

const afterSchema = z.uuid().optional();

/** What a browser may ask about stitches, always for its own player. No parameter names another one. */
// [impl:loyalty/fr-017#1]
export function createLoyaltyRoutes(
  options: Pick<LoyaltyOptions, "database" | "clock" | "logger" | "levelOf">,
): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();

  routes.get("/loyalty", async (context) => {
    const { accountId } = requirePlayer(context);
    return context.json((await readOverview(options, accountId)) satisfies Loyalty);
  });

  routes.get("/loyalty/grants", async (context) => {
    const { accountId } = requirePlayer(context);
    const after = afterSchema.safeParse(context.req.query("after"));
    if (!after.success) {
      throw new Refusal(400, "invalid_request", "`after` must be the identifier of a grant");
    }
    const page = await readGrants(options.database, accountId, after.data);
    return context.json(page satisfies LoyaltyGrants);
  });

  return routes;
}
