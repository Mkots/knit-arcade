import type { CalendarDay, ReceivedDay } from "@knit-arcade/contracts";
import { Dialog } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { buyBackTexts } from "../../texts/rewards.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { describeRefusal, readCode, useReceiveDay } from "./receive-day.ts";
import { describeReward } from "./reward-text.ts";

/** A missed day as the player saw it when the dialog was opened. */
export interface MissedDay extends Pick<CalendarDay, "day" | "reward"> {
  readonly price: number;
}

interface BuyBackDialogProps {
  readonly missed: MissedDay;
  /** The balance of the player now. */
  readonly stitches: number;
  readonly onClose: () => void;
  readonly onReceived: (received: ReceivedDay) => void;
}

/** The question before a day is bought back. Without enough stitches, there is nothing to confirm. */
// [impl:daily-rewards/fr-009#1]
export function BuyBackDialog({
  missed: { day, price, reward },
  stitches,
  onClose,
  onReceived,
}: BuyBackDialogProps): ReactElement {
  const texts = useTexts(buyBackTexts);
  const language = useLanguage();
  const { mutate, error, isPending } = useReceiveDay({ day, way: "bought_back", onReceived });
  const amount = (value: number): string => describeAmount(value, "stitches", language);
  const missing = price - stitches;
  const code = readCode(error);
  // Everything else is decided, and stays the same for this day.
  const isOpen = code === undefined || ["unavailable", "insufficient_balance"].includes(code);
  const parts = describeReward(reward, language);
  return (
    <Dialog
      open
      title={texts.title(formatsFor(language).day(day))}
      closeLabel={texts.cancel}
      onClose={onClose}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>{texts.price}</dt>
        <dd className="font-bold">{amount(price)}</dd>
        <dt>{texts.reward}</dt>
        <dd>
          {parts.stitches}
          {parts.booster !== undefined && <span className="block">{parts.booster}</span>}
        </dd>
        <dt>{texts.now}</dt>
        <dd>{amount(stitches)}</dd>
      </dl>
      {missing > 0 && !isPending && <p>{texts.missing(amount(missing))}</p>}
      <output className="font-bold">
        {isPending && texts.running}
        {!isPending && error !== null && describeRefusal(error, "bought_back", language)}
      </output>
      {isOpen && (missing <= 0 || isPending) && (
        <ActionButton
          {...(isPending && { "aria-disabled": true })}
          onClick={() => {
            if (!isPending) mutate();
          }}
        >
          {texts.confirm(amount(price))}
        </ActionButton>
      )}
    </Dialog>
  );
}
