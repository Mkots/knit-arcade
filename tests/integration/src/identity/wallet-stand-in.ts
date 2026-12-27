import type { AccountParticipant, IdentityOptions } from "@knit-arcade/api/identity";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

const STARTING_BALANCE = 1000;
const EMAIL_BONUS = 500;

interface WalletStandIn extends AccountParticipant {
  readonly grantEmailBonus: IdentityOptions["grantEmailBonus"];
  /** What the ledger says about an address. */
  readonly readPostings: (email: string) => Promise<number[]>;
  readonly countPostings: () => Promise<number>;
  /** The sum over all accounts of the ledger, also that of the arcade. */
  readonly sumPostings: () => Promise<number>;
  /** Lets the ledger refuse from now on, or work again. */
  readonly setBroken: (isBroken: boolean) => void;
}

/** Stands for the wallet: a ledger with two postings for each transaction, in the transaction of its cause. */
export async function createWalletStandIn(database: Database): Promise<WalletStandIn> {
  let isBroken = false;
  await sql`create table if not exists public.posting (
    account_id uuid references platform.account, amount integer not null, bonus_of uuid unique
  )`.execute(database);

  /** The posting without an account belongs to the arcade. */
  const post = async (tx: Transaction, accountId: string, amount: number): Promise<void> => {
    if (isBroken) throw new Error("The ledger refuses");
    await sql`insert into public.posting values (${accountId}, ${amount}), (null, ${-amount})`.execute(
      tx,
    );
  };
  return {
    name: "wallet",
    accountCreated: (tx, { accountId }) => post(tx, accountId, STARTING_BALANCE),
    grantEmailBonus: async (tx, accountId) => {
      if (isBroken) throw new Error("The ledger refuses");
      // As in the wallet, the unique key decides, and not the caller.
      const { rows } = await sql`
        insert into public.posting values (${accountId}, ${EMAIL_BONUS}, ${accountId})
        on conflict (bonus_of) do nothing returning amount`.execute(tx);
      if (rows.length > 0) {
        await sql`insert into public.posting values (null, ${-EMAIL_BONUS})`.execute(tx);
      }
      return { granted: rows.length > 0 };
    },
    closeAccount: async (tx, accountId) => {
      const amounts = await readAmounts(tx, accountId);
      await post(tx, accountId, -amounts.reduce((sum, amount) => sum + amount, 0));
    },
    exportAccount: async (tx, accountId) => ({ postings: await readAmounts(tx, accountId) }),
    readPostings: async (email) => {
      const { rows } = await sql<{ amount: number }>`
        select amount from public.posting join platform.account on id = account_id
        where email_key = ${email.toLowerCase()}`.execute(database);
      return rows.map(({ amount }) => amount);
    },
    countPostings: async () => {
      const { rows } = await sql`select from public.posting where account_id is not null`.execute(
        database,
      );
      return rows.length;
    },
    sumPostings: async () => {
      const { rows } = await sql<{ sum: number }>`
        select sum(amount)::integer as sum from public.posting`.execute(database);
      return rows[0]?.sum ?? 0;
    },
    setBroken: (value) => {
      isBroken = value;
    },
  };
}

async function readAmounts(tx: Transaction, accountId: string): Promise<number[]> {
  const { rows } = await sql<{ amount: number }>`
    select amount from public.posting where account_id = ${accountId}`.execute(tx);
  return rows.map(({ amount }) => amount);
}
