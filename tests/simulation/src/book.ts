import type { Currency } from "@knit-arcade/contracts";

/** Where value comes from or goes to, next to the wallets of the players. */
export type Cause =
  | "start"
  | "address"
  | "stake"
  | "continue"
  | "refund"
  | "payout"
  | "refill"
  | "spend"
  | "active day"
  | "entry"
  | "prize"
  | "level"
  | "quest"
  | "achievement"
  | "calendar"
  | "buying back"
  | "compensation"
  | "exchange"
  | "shop";

type Amounts = Map<Cause, number>;

/** What a player has, and what it came from. */
export interface Wallet {
  readonly beads: number;
  readonly stitches: number;
}

interface OpenWallet {
  beads: number;
  stitches: number;
  readonly history: Readonly<Record<Currency, Amounts>>;
}

/** Every movement has two sides: a wallet, and the account of its cause. */
export interface Book {
  readonly open: () => Wallet;
  /** A positive amount goes to the player. */
  readonly move: (wallet: Wallet, currency: Currency, cause: Cause, amount: number) => void;
  /** Everything that all players got from a cause, or gave for it. */
  readonly totals: (currency: Currency) => ReadonlyMap<Cause, number>;
  /** Throws unless everything adds up to zero and explains each balance. */
  readonly check: () => void;
}

const add = (amounts: Amounts, cause: Cause, amount: number): void =>
  void amounts.set(cause, (amounts.get(cause) ?? 0) + amount);
const sum = (amounts: Iterable<number>): number => {
  let total = 0;
  for (const amount of amounts) total += amount;
  return total;
};

export function createBook(): Book {
  const wallets = new Map<Wallet, OpenWallet>();
  const others: Readonly<Record<Currency, Amounts>> = { beads: new Map(), stitches: new Map() };

  const checkCurrency = (currency: Currency): void => {
    const owned = sum(Array.from(wallets.values(), (wallet) => wallet[currency]));
    const issued = sum(others[currency].values());
    if (owned + issued !== 0) throw new Error(`All ${currency} together are ${owned + issued}`);
    for (const { history, [currency]: balance } of wallets.values()) {
      const explained = sum(history[currency].values());
      if (explained !== balance) {
        throw new Error(`A balance of ${balance} ${currency} is explained by ${explained}`);
      }
    }
    // Each cause on its own as well, so that two mistakes cannot hide each other.
    for (const [cause, amount] of others[currency]) {
      const got = sum(
        Array.from(wallets.values(), ({ history }) => history[currency].get(cause) ?? 0),
      );
      if (got + amount !== 0) throw new Error(`The ${currency} of ${cause} differ`);
    }
  };

  return {
    open: () => {
      const wallet = {
        beads: 0,
        stitches: 0,
        history: { beads: new Map(), stitches: new Map() },
      } satisfies OpenWallet;
      wallets.set(wallet, wallet);
      return wallet;
    },
    move: (known, currency, cause, amount) => {
      const wallet = wallets.get(known);
      if (wallet === undefined) throw new Error("This wallet belongs to another book");
      if (!Number.isSafeInteger(amount)) throw new Error(`${amount} ${currency} for ${cause}`);
      if (wallet[currency] + amount < 0) throw new Error(`Too few ${currency} for ${cause}`);
      wallet[currency] += amount;
      add(wallet.history[currency], cause, amount);
      add(others[currency], cause, -amount);
    },
    totals: (currency) =>
      new Map(Array.from(others[currency], ([cause, amount]) => [cause, 0 - amount])),
    check: () => {
      checkCurrency("beads");
      checkCurrency("stitches");
    },
  };
}
