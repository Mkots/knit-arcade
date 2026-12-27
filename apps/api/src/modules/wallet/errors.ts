import { Refusal } from "../../refusal.ts";

/**
 * A caller broke the contract of the ledger. It is no answer for a player: the API reports it to the operator and says only that
 * something went wrong.
 */
export class LedgerDefect extends Error {
  override readonly name = "LedgerDefect";
  readonly code: "invalid_transaction" | "insufficient_balance";
  readonly kind: string;

  constructor(code: LedgerDefect["code"], kind: string, message: string) {
    super(`${message} (${kind})`);
    this.code = code;
    this.kind = kind;
  }
}

const MESSAGES = {
  insufficient_balance: "The balance does not cover the operation",
  idempotency_conflict: "The key was used with other content",
  wallet_closed: "The account was deleted",
};

/** An operation that the ledger does not carry out because of its state. The caller lets it undo the whole transaction. */
export function refusePosting(code: keyof typeof MESSAGES, kind: string): Refusal {
  return new Refusal(409, code, MESSAGES[code], { logged: { kind } });
}
