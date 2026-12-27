import { exchangeLimitDetailsSchema } from "@knit-arcade/contracts";

import { failureTexts } from "../../texts/errors.ts";
import { exchangeRefusalTexts, exchangeTexts } from "../../texts/exchange.ts";
import { PlatformError } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";

interface Balances {
  readonly stitches: number;
  readonly beads: number;
}

export function describeBalances({ stitches, beads }: Balances, language: Language): string {
  return textsIn(exchangeTexts, language).both(
    describeAmount(stitches, "stitches", language),
    describeAmount(beads, "beads", language),
  );
}

/** Why the platform refused an exchange or its preview. `step` is the smallest amount. */
export function describeRefusal(error: Error, step: number, language: Language): string {
  const texts = textsIn(exchangeRefusalTexts, language);
  const describe = (amount: number): string => describeAmount(amount, "stitches", language);
  const code = error instanceof PlatformError ? error.code : "unavailable";
  switch (code) {
    case "invalid_request":
      return texts.invalid_request(describe(step));
    case "exchange_limit_reached": {
      const details = exchangeLimitDetailsSchema.safeParse(
        error instanceof PlatformError ? error.details : undefined,
      );
      return texts.exchange_limit_reached(describe(details.data?.remaining ?? 0));
    }
    case "idempotency_conflict":
    case "part_closed":
    case "quote_outdated":
    case "insufficient_balance":
      return texts[code];
    default:
      return textsIn(failureTexts, language).unavailable;
  }
}
