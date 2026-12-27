import type { ConfirmPurchase, PurchaseQuestion } from "@knit-arcade/game-host";
import { Button, Dialog } from "@knit-arcade/ui";
import { type ReactElement, useCallback, useEffect, useState } from "react";

import { purchaseTexts } from "../../texts/play.ts";
import { Fact, Facts } from "../game-sessions/session-result.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";

/** So long the question ignores every input, because it may appear below a finger that plays. */
const READY_AFTER_MS = 500;

interface OpenQuestion extends Omit<PurchaseQuestion, "signal"> {
  readonly answer: (isConfirmed: boolean) => void;
}

/** The only place where a purchase of a game can be confirmed. The rules ask one question at a time. */
export function usePurchaseQuestion(): {
  readonly question: OpenQuestion | undefined;
  readonly confirm: ConfirmPurchase;
} {
  const [question, setQuestion] = useState<OpenQuestion>();
  const confirm = useCallback<ConfirmPurchase>(({ signal, ...content }) => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const answer = (isConfirmed: boolean): void => {
      setQuestion(undefined);
      resolve(isConfirmed);
    };
    signal.addEventListener("abort", () => answer(false), { once: true });
    setQuestion({ ...content, answer });
    return promise;
  }, []);
  return { question, confirm };
}

interface PurchaseDialogProps {
  readonly question: OpenQuestion | undefined;
  /** The title of the game that asks. */
  readonly game: string;
}

// [impl:game-integration/fr-010#1]
export function PurchaseDialog({ question, game }: PurchaseDialogProps): ReactElement {
  const texts = useTexts(purchaseTexts);
  const isReady = useReady(question);
  const { kind = "continue" } = question ?? {};
  const isCovered = question === undefined || question.balance >= question.price;
  return (
    <Dialog
      open={question !== undefined}
      title={texts[kind]}
      closeLabel={isCovered ? texts.refuse : texts.close}
      onClose={() => question?.answer(false)}
      canClose={isReady}
      startsWithClose
    >
      <p>{texts[`${kind}Text`](game)}</p>
      {question !== undefined && (
        <Offer question={question} isReady={isReady} isCovered={isCovered} />
      )}
    </Dialog>
  );
}

function Offer({
  question: { price, balance, answer },
  isReady,
  isCovered,
}: {
  readonly question: OpenQuestion;
  readonly isReady: boolean;
  readonly isCovered: boolean;
}): ReactElement {
  const texts = useTexts(purchaseTexts);
  const language = useLanguage();
  const beads = (amount: number): string => describeAmount(amount, "beads", language);
  return (
    <>
      <Facts>
        <Fact name={texts.price}>{beads(price)}</Fact>
        <Fact name={texts.balance}>{beads(balance)}</Fact>
      </Facts>
      {isCovered ? (
        <Button
          {...(!isReady && { "aria-disabled": true })}
          onClick={() => {
            if (isReady) answer(true);
          }}
        >
          {texts.confirm(beads(price))}
        </Button>
      ) : (
        <p>{texts.tooExpensive}</p>
      )}
    </>
  );
}

/** False for a moment after each new question. */
// [impl:game-integration/fr-011#1]
function useReady(question: OpenQuestion | undefined): boolean {
  const [readyFor, setReadyFor] = useState<OpenQuestion>();
  useEffect(() => {
    if (question === undefined) return;
    const timer = setTimeout(() => setReadyFor(question), READY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [question]);
  return question !== undefined && readyFor === question;
}
