import type { AccountParticipant, IdentityOptions } from "@knit-arcade/api/identity";
import { createWallet } from "@knit-arcade/api/wallet";
import type { Database } from "@knit-arcade/database";
import { createClock } from "@knit-arcade/properties";
import { sql } from "kysely";

interface RecordedWallet extends AccountParticipant {
  readonly grantEmailBonus: IdentityOptions["grantEmailBonus"];
  /** Takes beads as an administrator does, who says why. */
  readonly correct: (accountId: string, reason: string) => Promise<void>;
  /** The movements of beads that the ledger has for an address, the oldest first. */
  readonly readPostings: (email: string) => Promise<number[]>;
  /** How many movements all players have together. */
  readonly countPostings: () => Promise<number>;
  /** The sum of each currency over all accounts of the ledger, also those of the arcade. */
  readonly sumPostings: () => Promise<{ readonly currency: string; readonly sum: number }[]>;
  /** Lets every operation fail after it has written, or work again. */
  readonly setBroken: (isBroken: boolean) => void;
}

/** The wallet of the platform, with what these tests ask its ledger. */
export function createRecordedWallet(database: Database): RecordedWallet {
  const clock = createClock(new Date("2027-01-04T18:00:00.000Z"));
  const wallet = createWallet({ clock, names: {} });
  const participant = wallet.walletParticipant;
  let isBroken = false;
  const failIfBroken = (): void => {
    if (isBroken) throw new Error("The ledger fails");
  };
  return {
    ...participant,
    accountCreated: async (tx, account) => {
      await participant.accountCreated?.(tx, account);
      failIfBroken();
    },
    grantEmailBonus: async (tx, accountId) => {
      const result = await wallet.grantEmailBonus(tx, accountId);
      failIfBroken();
      return result;
    },
    correct: async (accountId, reason) => {
      const result = await database.transaction().execute((tx) =>
        wallet.adjustBalance(tx, {
          accountId,
          currency: "beads",
          amount: -300,
          reason,
          key: `admin:${accountId}`,
          actor: { administratorId: accountId },
        }),
      );
      if (result.status !== "done") throw new Error(`The correction was refused: ${result.code}`);
    },
    readPostings: async (email) => {
      const { rows } = await sql<{ amount: string }>`
        select amount from platform.ledger_posting as posting
        join platform.ledger_transaction as recorded on recorded.id = posting.transaction_id
        join platform.account on account.id = posting.account_id
        where email_key = ${email.toLowerCase()} and currency = 'beads'
        order by recorded.sequence`.execute(database);
      return rows.map(({ amount }) => Number(amount));
    },
    countPostings: async () => {
      const { rows } = await sql`
        select from platform.ledger_posting where side = 'player'`.execute(database);
      return rows.length;
    },
    sumPostings: async () => {
      const { rows } = await sql<{ currency: string; sum: string }>`
        select currency, sum(amount) as sum from platform.ledger_posting
        group by currency order by currency`.execute(database);
      return rows.map(({ currency, sum }) => ({ currency, sum: Number(sum) }));
    },
    setBroken: (value) => {
      isBroken = value;
    },
  };
}
