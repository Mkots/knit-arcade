import { Dialog } from "@knit-arcade/ui";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { confirmExchangeTexts, exchangeTexts } from "../../texts/exchange.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { describeBalances, describeRefusal } from "./describe.ts";
import {
  closeConfirmation,
  openConfirmation,
  type Outcome,
  readOutcome,
  sendExchange,
  usePendingExchange,
} from "./pending-exchange.ts";

/** The question before an exchange. It names exactly what is sent. */
// [impl:currency-exchange/fr-013#1]
export function ConfirmExchange(): ReactElement | null {
  const texts = useTexts(confirmExchangeTexts);
  const { final } = useTexts(exchangeTexts);
  const language = useLanguage();
  const client = useQueryClient();
  const pending = usePendingExchange();
  if (!("intent" in pending) || !pending.isShown) return null;
  const { stage, intent } = pending;
  const { stitches, beads, balancesAfter } = intent.quote;
  const given = describeAmount(stitches, "stitches", language);
  return (
    <Dialog
      open
      title={texts.title(given)}
      closeLabel={texts.cancel}
      onClose={() => closeConfirmation(intent)}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>{texts.give}</dt>
        <dd className="font-bold">{given}</dd>
        <dt>{texts.get}</dt>
        <dd className="font-bold">{describeAmount(beads, "beads", language)}</dd>
        <dt>{texts.afterwards}</dt>
        <dd>{describeBalances(balancesAfter, language)}</dd>
      </dl>
      <p>{final}</p>
      <output className="font-bold">
        {stage === "sent" && texts.running}
        {stage === "unknown" && texts.unknown}
      </output>
      {/* Stays where it is while the request runs, so that nobody loses the focus. */}
      <ActionButton
        {...(stage === "sent" && { "aria-disabled": true })}
        onClick={() => void sendExchange(client)}
      >
        {stage === "asked" ? texts.confirm : texts.repeat}
      </ActionButton>
    </Dialog>
  );
}

/** What became of the last exchange, and the way back to one whose result is unknown. Independent of the state of the section. */
export function ExchangeProgress({ step }: { readonly step: number }): ReactElement {
  const texts = useTexts(confirmExchangeTexts);
  const language = useLanguage();
  const client = useQueryClient();
  const pending = usePendingExchange();
  const isLeft = isUnfinished(pending);
  const outcome = "outcome" in pending ? pending.outcome : undefined;
  return (
    <>
      <output className="block max-w-[70ch] font-bold">
        {isLeft && (pending.stage === "sent" ? texts.running : texts.unknown)}
        {outcome !== undefined && <OutcomeText outcome={outcome} step={step} />}
        {pending.stage === "unread" && ` ${texts.unread}`}
      </output>
      {isLeft && (
        <div>
          <ActionButton onClick={openConfirmation}>
            {texts.open(describeAmount(pending.intent.quote.stitches, "stitches", language))}
          </ActionButton>
        </div>
      )}
      {pending.stage === "unread" && (
        <div>
          <ActionButton onClick={() => void readOutcome(client, pending.outcome)}>
            {texts.readAgain}
          </ActionButton>
        </div>
      )}
    </>
  );
}

type Pending = ReturnType<typeof usePendingExchange>;

/** The player closed the confirmation before the result was known. Nothing else can be exchanged until it is. */
export const isUnfinished = (
  pending: Pending,
): pending is Extract<Pending, { readonly intent: unknown }> =>
  "intent" in pending && pending.stage !== "asked" && !pending.isShown;

function OutcomeText({
  outcome,
  step,
}: {
  readonly outcome: Outcome;
  readonly step: number;
}): string {
  const texts = useTexts(confirmExchangeTexts);
  const language = useLanguage();
  if (outcome.kind === "refused") {
    return texts.refused(describeRefusal(outcome.error, step, language));
  }
  const { stitches, beads } = outcome.exchange;
  return texts.done(
    describeAmount(stitches, "stitches", language),
    describeAmount(beads, "beads", language),
  );
}
