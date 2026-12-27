import type { Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import { type BundleGrant, type BundleResult, grantBundle } from "./bundles.ts";
import type { DailyRewardsOptions } from "./dependencies.ts";
import { createDailyRewardsRoutes } from "./routes.ts";

export { rewardsParticipant } from "./account-participant.ts";
export { effectiveBooster } from "./boosters.ts";
export type { BundleGrant, BundleResult } from "./bundles.ts";
export type { DailyRewardsOptions } from "./dependencies.ts";
export {
  BOOSTER_PERMILLE,
  type Bundle,
  nextBooster,
  PLAIN_PERMILLE,
  priceOfDay,
  rewardOfDay,
  type RewardSource,
} from "./rules.ts";
export { createCalendarKind } from "./themes.ts";

interface DailyRewardsModule {
  readonly routes: Hono<ApiEnvironment>;
  /** Gives everything in a bundle, once for each source key. It locks the account and then the wallet. */
  readonly grantBundle: (tx: Transaction, grant: BundleGrant) => Promise<BundleResult>;
}

/** The calendar of a month, the bundles that features grant, and the boosters of players. */
export function createDailyRewards(options: DailyRewardsOptions): DailyRewardsModule {
  return {
    routes: createDailyRewardsRoutes(options),
    grantBundle: (tx, grant) => grantBundle(tx, options, grant),
  };
}
