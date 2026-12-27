import { type GameSession, gameSessionSchema } from "@knit-arcade/contracts";
import type { GameResult } from "@knit-arcade/game-host";
import { Button } from "@knit-arcade/ui";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useEffect, useState } from "react";

import { resultTexts } from "../../texts/play.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { nextReadMs, RESULT_TIMEOUT_MS } from "./result-schedule.ts";

export const gameSessionQuery = (id: string) =>
  queryOptions({
    queryKey: ["game-sessions", id],
    queryFn: ({ signal }) =>
      askPlatform(`/game-sessions/${id}`, { schema: gameSessionSchema, signal }),
    retry: false,
  });

/** What a paid session was worth. It is asked for until the platform has decided. */
export function PaidResult({
  sessionId,
  result,
}: {
  readonly sessionId: string;
  /** What the game said at its end. */
  readonly result: GameResult | undefined;
}): ReactElement {
  const texts = useTexts(resultTexts);
  const [endedAt] = useState(() => Date.now());
  const [isLate, setIsLate] = useState(false);
  const { data: session } = useQuery({
    ...gameSessionQuery(sessionId),
    refetchInterval: ({ state }) =>
      !isFinal(state.data) && (nextReadMs(Date.now() - endedAt) ?? false),
  });
  useEffect(() => {
    const timer = setTimeout(() => setIsLate(true), RESULT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  const waiting = isLate ? texts.late : texts.waiting;
  return (
    <>
      <GameNumbers result={session?.result ?? result} />
      <div aria-live="polite">
        {session !== undefined && isFinal(session) ? <Worth session={session} /> : <p>{waiting}</p>}
      </div>
    </>
  );
}

function isFinal(session: GameSession | undefined): boolean {
  return session?.state === "settled" || session?.state === "refunded";
}

function Worth({ session: { result, refund } }: { readonly session: GameSession }): ReactElement {
  const texts = useTexts(resultTexts);
  const { number } = formatsFor(useLanguage());
  if (refund !== null) return <p>{texts.refund(number(refund.amount))}</p>;
  const beads = (amount: number): string => texts.beads(number(amount));
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
      <Fact name={texts.spend} value={beads(result?.spend ?? 0)} />
      <Fact name={texts.payout} value={beads(result?.payout ?? 0)} />
      {result !== null && result.returned > 0 && (
        <Fact name={texts.returned} value={beads(result.returned)} />
      )}
    </dl>
  );
}

interface DemoResultProps {
  readonly result: GameResult | undefined;
  readonly onAgain: () => void;
  /** Where a guest signs in and comes back. A player has no need for it. */
  readonly signInTo: string | undefined;
}

/** The end of a demo, with what a visitor can do next. */
export function DemoResult({ result, onAgain, signInTo }: DemoResultProps): ReactElement {
  const texts = useTexts(resultTexts);
  return (
    <>
      <GameNumbers result={result} />
      <p>{texts.demo}</p>
      <Button onClick={onAgain}>{texts.again}</Button>
      {signInTo !== undefined && (
        <Link
          to="/sign-in"
          search={{ to: signInTo }}
          className="inline-flex min-h-11 items-center underline"
        >
          {texts.signIn}
        </Link>
      )}
    </>
  );
}

function GameNumbers({
  result,
}: {
  readonly result: Pick<GameResult, "outcome" | "score" | "performance"> | undefined;
}): ReactElement | null {
  const texts = useTexts(resultTexts);
  const { number } = formatsFor(useLanguage());
  if (result === undefined) return null;
  const { outcome, score, performance } = result;
  return (
    <>
      <p>{texts[outcome]}</p>
      {score !== null && performance !== null && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <Fact name={texts.score} value={number(score)} />
          <Fact name={texts.performance} value={texts.ofThousand(number(performance))} />
        </dl>
      )}
    </>
  );
}

function Fact({ name, value }: { readonly name: string; readonly value: string }): ReactElement {
  return (
    <>
      <dt>{name}</dt>
      <dd className="font-bold">{value}</dd>
    </>
  );
}
