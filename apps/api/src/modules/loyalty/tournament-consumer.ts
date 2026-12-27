import { tournamentFinalizedSchema } from "@knit-arcade/contracts";

import type { EventConsumer } from "../outbox/index.ts";
import { describeEntry } from "./causes.ts";
import type { LoyaltyOptions } from "./dependencies.ts";
import { grantStitches } from "./grant.ts";

/** Grants the stitches of each paid entry in a transaction of its own, so that a long list never holds many wallets. */
// [impl:loyalty/fr-006#1]
export function createTournamentConsumer(
  dependencies: Pick<LoyaltyOptions, "clock" | "logger" | "post" | "lockAccount" | "lockWallets">,
): EventConsumer {
  const { lockAccount, lockWallets } = dependencies;
  return {
    name: "loyalty.tournament",
    events: ["tournament.finalized"],
    accountsOf: ({ payload }) => {
      const { entries } = tournamentFinalizedSchema.parse(payload);
      return [...new Set(entries.map(({ accountId }) => accountId))];
    },
    handle: async (tx, { payload, occurredAt }, accountId) => {
      if (accountId === null) throw new Error("An entry belongs to a player");
      // A blocked player keeps what follows from an earlier spend, but a deleted one has no wallet any more.
      if ((await lockAccount(tx, accountId)) === "closed") return;
      await lockWallets(tx, [accountId]);
      const tournament = tournamentFinalizedSchema.parse(payload);
      await grantStitches(tx, dependencies, describeEntry(tournament, accountId, occurredAt));
    },
  };
}
