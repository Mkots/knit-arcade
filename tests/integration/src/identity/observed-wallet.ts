import type { AccountParticipant } from "@knit-arcade/api/identity";
import { createWallet } from "@knit-arcade/api/wallet";
import type { Database } from "@knit-arcade/database";

interface ObservedWallet extends AccountParticipant {
  /** What the ledger says about an address. */
  readonly readPostings: (email: string) => Promise<number[]>;
  /** The postings of all players. */
  readonly countPostings: () => Promise<number>;
  /** Lets the transaction fail after the wallet has written, or work again. */
  readonly setBroken: (isBroken: boolean) => void;
}

/** The wallet of the platform, whose ledger the test reads. */
export function observeWallet(database: Database, clock: () => Date): ObservedWallet {
  const { walletParticipant } = createWallet({ clock, names: {} });
  let isBroken = false;
  const postings = () =>
    database.selectFrom("platform.ledger_posting as posting").where("posting.side", "=", "player");
  return {
    ...walletParticipant,
    accountCreated: async (tx, account) => {
      await walletParticipant.accountCreated?.(tx, account);
      if (isBroken) throw new Error("The ledger refuses");
    },
    readPostings: async (email) => {
      const rows = await postings()
        .innerJoin("platform.account as account", "account.id", "posting.account_id")
        .select("posting.amount")
        .where("account.email_key", "=", email.toLowerCase())
        .execute();
      return rows.map(({ amount }) => Number(amount));
    },
    countPostings: async () => (await postings().select("posting.amount").execute()).length,
    setBroken: (value) => {
      isBroken = value;
    },
  };
}
