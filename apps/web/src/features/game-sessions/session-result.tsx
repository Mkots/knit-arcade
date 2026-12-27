import type { GameSession } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { refundTexts, worthTexts } from "../../texts/game-sessions.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { SessionProgress } from "../progression/session-progress.tsx";
import { describeAmount } from "../wallet/amounts.ts";

interface Numbers {
  readonly outcome: "completed" | "defeated" | "abandoned" | "failed";
  readonly score: number | null;
  readonly performance: number | null;
}

/** How a paid session ended: the numbers of the game and what they were worth, or why the stake came back. */
export function SessionResult({ session }: { readonly session: GameSession }): ReactElement {
  const reasons = useTexts(refundTexts);
  const { result, refund } = session;
  return (
    <>
      <GameNumbers result={result ?? undefined} />
      {refund !== null && <p>{reasons[refund.reason]}</p>}
      <SessionWorth session={session} />
    </>
  );
}

/** What the game itself says at its end. */
export function GameNumbers({
  result,
}: {
  readonly result: Numbers | undefined;
}): ReactElement | null {
  const texts = useTexts(worthTexts);
  const { number } = formatsFor(useLanguage());
  if (result === undefined) return null;
  const { outcome, score, performance } = result;
  return (
    <>
      <p>{texts[outcome]}</p>
      {score !== null && performance !== null && (
        <Facts>
          <Fact name={texts.score}>{number(score)}</Fact>
          <Fact name={texts.performance}>{texts.ofThousand(number(performance))}</Fact>
        </Facts>
      )}
    </>
  );
}

/** What only the platform decides, so it is known after the settlement or the refund. */
export function SessionWorth({
  session: { result, effects, refund },
}: {
  readonly session: Pick<GameSession, "result" | "effects" | "refund">;
}): ReactElement | null {
  const texts = useTexts(worthTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const beads = (amount: number): string => describeAmount(amount, "beads", language);
  if (refund !== null) return <p>{texts.refund(beads(refund.amount))}</p>;
  if (result === null) return null;
  const loyalty = effects?.loyalty ?? null;
  const progression = effects?.progression ?? null;
  return (
    <>
      <Facts>
        <Fact name={texts.spend}>{beads(result.spend)}</Fact>
        <Fact name={texts.payout}>{beads(result.payout)}</Fact>
        {result.returned > 0 && <Fact name={texts.returned}>{beads(result.returned)}</Fact>}
        {loyalty !== null && <Fact name={texts.stitches}>{number(loyalty.stitches)}</Fact>}
      </Facts>
      {loyalty?.provisional === true && <Provisional />}
      {progression !== null && <SessionProgress progress={progression} />}
    </>
  );
}

function Provisional(): ReactElement {
  const texts = useTexts(worthTexts);
  // Its page comes with 009.
  const loyalty: string = "/loyalty";
  return (
    <p>
      {texts.provisional}{" "}
      <Link to={loyalty} className="inline-flex min-h-11 items-center underline">
        {texts.loyalty}
      </Link>
    </p>
  );
}

export function Facts({ children }: { readonly children: ReactNode }): ReactElement {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">{children}</dl>;
}

export function Fact({
  name,
  children,
}: {
  readonly name: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <>
      <dt>{name}</dt>
      <dd className="font-bold">{children}</dd>
    </>
  );
}
