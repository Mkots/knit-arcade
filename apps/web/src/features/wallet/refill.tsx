import { type Wallet, refillAnswerSchema } from "@knit-arcade/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useId, useRef } from "react";

import { failureTexts } from "../../texts/errors.ts";
import { walletTexts } from "../../texts/wallet.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { describeFailure } from "../app-shell/failure.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "./amounts.ts";
import { refreshWallet } from "./wallet-query.ts";

/** The refill of the day. The button stays where it is, so that nobody loses the focus, and always says why it does nothing. */
// [impl:wallet/fr-020#1]
export function Refill({ refill }: Pick<Wallet, "refill">): ReactElement {
  const texts = useTexts(walletTexts);
  const language = useLanguage();
  const client = useQueryClient();
  const reasonId = useId();
  /** One intent keeps its key until the platform has decided about it. */
  const intent = useRef<string>(undefined);
  const { mutate, data, error, isPending } = useMutation({
    mutationFn: () => {
      intent.current ??= crypto.randomUUID();
      return askPlatform("/wallet/refill", {
        method: "POST",
        idempotencyKey: intent.current,
        schema: refillAnswerSchema,
      });
    },
    onSuccess: () => {
      intent.current = undefined;
    },
    onError: (failure) => {
      if (failure instanceof PlatformError && failure.code !== "unavailable") {
        intent.current = undefined;
      }
    },
    // The page never calculates a balance.
    onSettled: () => refreshWallet(client),
  });
  const isPossible = refill.state === "available" && !isPending;
  const beads = (amount: number): string => describeAmount(amount, "beads", language);

  return (
    <div className="flex flex-col items-start gap-3">
      <ActionButton
        aria-describedby={reasonId}
        {...(!isPossible && { "aria-disabled": true })}
        onClick={() => {
          if (isPossible) mutate();
        }}
      >
        {texts.refill(beads(refill.fillsUpTo))}
      </ActionButton>
      <p id={reasonId} className="text-bark max-w-[70ch]">
        <RefillReason refill={refill} />
      </p>
      <output className="font-bold">
        {data !== undefined && texts.refilled(beads(data.added), beads(data.beads))}
        {error !== null && <RefillFailure error={error} />}
      </output>
    </div>
  );
}

/** Whether the refill is possible now, and otherwise why it is not. */
export function RefillReason({ refill }: Pick<Wallet, "refill">): ReactElement {
  const texts = useTexts(walletTexts);
  const below = describeAmount(refill.belowBeads, "beads", useLanguage());
  switch (refill.state) {
    case "available":
      return <>{texts.refillAvailable(below)}</>;
    case "balance_sufficient":
      return <>{texts.refillSufficient(below)}</>;
    case "open_session":
      return <>{texts.refillInSession}</>;
    case "used_today":
      return (
        <>
          {texts.refillUsed} {refill.nextAt !== null && <Instant value={refill.nextAt} isEnd />}
        </>
      );
  }
}

function RefillFailure({ error }: { readonly error: Error }): ReactElement {
  const texts = useTexts(walletTexts);
  const failures = useTexts(failureTexts);
  // The page reads the wallet again, and then shows the reason beside the button.
  if (error instanceof PlatformError && error.code.startsWith("refill_")) {
    return <>{texts.refillRefused}</>;
  }
  const failure = describeFailure(error);
  return (
    <>
      {texts.refillFailed}{" "}
      {failure.kind === "unknown" ? texts.refillUnknown : failures[failure.code]}
    </>
  );
}
