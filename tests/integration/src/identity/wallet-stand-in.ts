import type { AccountParticipant } from "@knit-arcade/api/identity";
import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

const STARTING_BALANCE = 1000;

interface WalletStandIn extends AccountParticipant {
  /** What the ledger says about an address. */
  readonly readPostings: (email: string) => Promise<number[]>;
  readonly countPostings: () => Promise<number>;
  /** Lets the starting balance fail from now on, or work again. */
  readonly setBroken: (isBroken: boolean) => void;
}

/** Stands for the wallet: one posting for the starting balance, in the transaction of the registration. */
export async function createWalletStandIn(database: Database): Promise<WalletStandIn> {
  let isBroken = false;
  await sql`create table if not exists public.posting (
    account_id uuid not null references platform.account, amount integer not null
  )`.execute(database);
  return {
    name: "wallet",
    accountCreated: async (tx, { accountId }) => {
      if (isBroken) throw new Error("The ledger refuses");
      await sql`insert into public.posting values (${accountId}, ${STARTING_BALANCE})`.execute(tx);
    },
    closeAccount: () => Promise.resolve(),
    readPostings: async (email) => {
      const { rows } = await sql<{ amount: number }>`
        select amount from public.posting join platform.account on id = account_id
        where email_key = ${email.toLowerCase()}`.execute(database);
      return rows.map(({ amount }) => amount);
    },
    countPostings: async () => {
      const { rows } = await sql`select from public.posting`.execute(database);
      return rows.length;
    },
    setBroken: (value) => {
      isBroken = value;
    },
  };
}
