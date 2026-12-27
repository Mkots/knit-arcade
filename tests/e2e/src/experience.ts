import { randomUUID } from "node:crypto";

import { createProgression } from "@knit-arcade/api/progression";
import type { XpSource } from "@knit-arcade/contracts";
import { pino } from "pino";

import { changeWallet } from "./ledger.ts";

const clock = (): Date => new Date();
const unexpected = (): never => {
  throw new Error("Nothing asks for this while XP are awarded");
};

/** Gives a player XP through the module of the progression. The levels are marked as received, without their beads, boosters and items. */
export async function giveXp(
  email: string,
  ...causes: readonly (readonly [source: XpSource, xp: number])[]
): Promise<void> {
  await changeWallet(email, async (_wallet, tx, accountId) => {
    const { awardXp } = createProgression({
      database: tx,
      clock,
      logger: pino({ level: "silent" }),
      reportError: unexpected,
      lockAccount: () => Promise.resolve("active"),
      lockWallets: () => Promise.resolve(),
      publish: () => Promise.resolve(),
      grantBundle: (_tx, { bundle }) =>
        Promise.resolve({
          status: "granted",
          grantId: randomUUID(),
          repeated: false,
          beads: bundle.beads ?? 0,
          stitches: 0,
          boosters: [],
          items: (bundle.items ?? []).map((itemId) => ({
            itemId,
            outcome: "granted",
            stitches: 0,
          })),
        }),
      presentItem: unexpected,
    });
    for (const [source, baseXp] of causes) {
      const cause = { accountId, source, sourceId: randomUUID(), baseXp, occurredAt: clock() };
      // One transaction has one connection.
      // oxlint-disable-next-line no-await-in-loop
      await awardXp(tx, cause);
    }
  });
}
