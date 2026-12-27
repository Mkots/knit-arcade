import type { ExchangeState } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, type SubmitEvent, useEffect, useId, useState } from "react";

import { exchangeTexts } from "../../texts/exchange.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useTexts } from "../language/texts.ts";
import { quoteQuery } from "./get-exchange.ts";
import { askForConfirmation } from "./pending-exchange.ts";
import { Preview } from "./preview.tsx";

/** The platform is asked for a preview when the player has paused this long. */
const PAUSE_MS = 300;

interface ExchangeFormProps {
  readonly state: ExchangeState;
  /** False while the state is read again, or an earlier exchange is not finished. */
  readonly isReady: boolean;
  /** The text of the field. The platform says whether the amount is possible. */
  readonly amount: string;
  readonly onChange: (amount: string) => void;
}

export function ExchangeForm({
  state,
  isReady,
  amount,
  onChange,
}: ExchangeFormProps): ReactElement {
  const texts = useTexts(exchangeTexts);
  const settled = usePaused(amount);
  const query = useQuery(quoteQuery(Number(settled), state));
  const quote = settled === amount && !query.isFetching ? query : undefined;
  const confirmable = isReady && quote?.error === null ? quote.data : undefined;

  const ask = (event: SubmitEvent): void => {
    event.preventDefault();
    if (confirmable !== undefined) askForConfirmation(confirmable);
  };
  return (
    <form noValidate className="flex flex-col items-start gap-4" onSubmit={ask}>
      <AmountField state={state} amount={amount} onChange={onChange} />
      <Preview quote={quote} step={state.rate.stitches} />
      <ActionButton type="submit" {...(confirmable === undefined && { "aria-disabled": true })}>
        {texts.exchange}
      </ActionButton>
    </form>
  );
}

/** The value as soon as it has stayed the same for a moment. */
function usePaused(value: string): string {
  const [paused, setPaused] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(value), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return paused;
}

function AmountField({
  state: { rate, largestAmount },
  amount,
  onChange,
}: Omit<ExchangeFormProps, "isReady">): ReactElement {
  const texts = useTexts(exchangeTexts);
  const id = useId();
  const step = rate.stitches;
  const steps = Number(amount) / step;
  const choose = (stitches: number): void =>
    onChange(String(Math.min(Math.max(stitches, step), largestAmount)));
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-bold">
        {texts.amount}
      </label>
      <div className="flex flex-wrap gap-2">
        <StepButton
          sign="−"
          name={texts.less}
          onChoose={() => choose((Math.ceil(steps) - 1) * step)}
        />
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={step}
          max={largestAmount}
          step={step}
          value={amount}
          onChange={(event) => onChange(event.target.value)}
          className="border-bark bg-wool text-ink focus-visible:ring-ink min-h-11 w-32 rounded-lg border-2 px-4 focus-visible:ring-2"
        />
        <StepButton
          sign="+"
          name={texts.more}
          onChoose={() => choose((Math.floor(steps) + 1) * step)}
        />
        <StepButton name={texts.takeLargest} onChoose={() => choose(largestAmount)} />
      </div>
    </div>
  );
}

interface StepButtonProps {
  readonly name: string;
  /** Shown instead of the name. */
  readonly sign?: string;
  readonly onChoose: () => void;
}

function StepButton({ name, sign, onChoose }: StepButtonProps): ReactElement {
  return (
    <button
      type="button"
      {...(sign !== undefined && { "aria-label": name })}
      onClick={onChoose}
      className="rounded-patch border-seam bg-linen min-h-11 min-w-11 border px-4 font-bold"
    >
      {sign ?? name}
    </button>
  );
}
