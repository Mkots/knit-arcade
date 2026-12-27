import type { ExchangeState } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";

import { exchangeStateTexts, exchangeTexts } from "../../texts/exchange.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { Comparison } from "./comparison.tsx";
import { ConfirmExchange, ExchangeProgress, isUnfinished } from "./confirm-exchange.tsx";
import { describeBalances } from "./describe.ts";
import { ExchangeForm } from "./exchange-form.tsx";
import { exchangeQuery } from "./get-exchange.ts";
import { usePendingExchange } from "./pending-exchange.ts";

const LINES = 18;

// [impl:currency-exchange/fr-008#1]
export function ExchangeSection(): ReactElement {
  const texts = useTexts(exchangeTexts);
  const query = useQuery(exchangeQuery);
  const pending = usePendingExchange();
  const [chosen, setChosen] = useState<string>();
  const step = query.data?.rate.stitches ?? 0;
  return (
    <>
      <LoadedSection
        title={texts.title}
        query={query}
        lines={LINES}
        hidesOutdated
        controls={<ExchangeProgress step={step} />}
      >
        {(state) => (
          <>
            <Situation state={state} />
            {state.state !== "available" && <Reason state={state} />}
            {state.state === "available" && !isUnfinished(pending) && (
              <ExchangeForm
                state={state}
                isReady={pending.stage === "none" && !query.isFetching}
                amount={chosen ?? String(step)}
                onChange={setChosen}
              />
            )}
            <Comparison comparison={state.comparison} />
          </>
        )}
      </LoadedSection>
      <ConfirmExchange />
    </>
  );
}

function Situation({ state }: { readonly state: ExchangeState }): ReactElement {
  const texts = useTexts(exchangeTexts);
  const language = useLanguage();
  const { rate, balances, limit, largestAmount } = state;
  const stitches = (amount: number): string => describeAmount(amount, "stitches", language);
  const facts: readonly (readonly [string, ReactNode])[] = [
    [
      texts.rate,
      texts.rateValue(stitches(rate.stitches), describeAmount(rate.beads, "beads", language)),
    ],
    [texts.have, describeBalances(balances, language)],
    [texts.left, texts.leftValue(stitches(limit.remaining), stitches(limit.perDay))],
    [texts.resets, <Instant key="resets" value={limit.resetsAt} isEnd />],
    [texts.largest, stitches(largestAmount)],
  ];
  return (
    <dl className="xs:grid-cols-[auto_1fr] grid gap-x-4 gap-y-1">
      {facts.map(([name, value]) => (
        <div key={name} className="xs:contents">
          <dt className="text-bark">{name}</dt>
          <dd className="font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Why there is no button. The facts above say when the limit starts again. */
function Reason({ state: { state, rate } }: { readonly state: ExchangeState }): ReactElement {
  const texts = useTexts(exchangeStateTexts);
  const step = describeAmount(rate.stitches, "stitches", useLanguage());
  return (
    <p className="rounded-mark border-seam max-w-[70ch] border p-4">
      {state === "switched_off" && texts.switched_off}
      {state === "limit_reached" && texts.limit_reached}
      {state === "too_few_stitches" && texts.too_few_stitches(step)}
    </p>
  );
}
