import type { ExchangeQuote } from "@knit-arcade/contracts";
import { Button } from "@knit-arcade/ui";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { exchangeTexts } from "../../texts/exchange.ts";
import { describeFailure } from "../app-shell/failure.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { describeBalances, describeRefusal } from "./describe.ts";

interface PreviewProps {
  /** The answer for the amount in the field, or nothing while it is being changed. */
  readonly quote: Pick<UseQueryResult<ExchangeQuote>, "data" | "error" | "refetch"> | undefined;
  readonly step: number;
}

/** What the chosen amount would do, in the words of a sentence, so that it can be announced as one. */
// [impl:currency-exchange/fr-009#1]
export function Preview({ quote, step }: PreviewProps): ReactElement {
  const texts = useTexts(exchangeTexts);
  const language = useLanguage();
  const error = quote?.error ?? null;
  return (
    <div className="flex min-h-18 flex-col items-start gap-2">
      <output className="max-w-[70ch]">
        {error !== null && describeRefusal(error, step, language)}
        {error === null && quote?.data !== undefined && <Effect {...quote.data} />}
      </output>
      {error !== null && describeFailure(error).kind === "unavailable" && (
        <Button onClick={() => void quote?.refetch()}>{texts.retry}</Button>
      )}
    </div>
  );
}

function Effect({ stitches, beads, balancesAfter }: ExchangeQuote): ReactElement {
  const texts = useTexts(exchangeTexts);
  const language = useLanguage();
  const given = describeAmount(stitches, "stitches", language);
  const received = describeAmount(beads, "beads", language);
  return (
    <>
      <strong>{texts.preview(given, received)}</strong>{" "}
      {texts.previewAfter(describeBalances(balancesAfter, language))} {texts.final}
    </>
  );
}
