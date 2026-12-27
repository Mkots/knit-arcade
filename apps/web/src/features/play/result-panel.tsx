import type { GameResult } from "@knit-arcade/game-host";
import { Button } from "@knit-arcade/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useEffect, useState } from "react";

import { resultTexts } from "../../texts/play.ts";
import { refreshBoosters } from "../calendar/calendar-queries.ts";
import { refreshQuests } from "../daily-quests/queries.ts";
import { gameSessionQuery, isFinal } from "../game-sessions/session-queries.ts";
import { GameNumbers, SessionWorth } from "../game-sessions/session-result.tsx";
import { useTexts } from "../language/texts.ts";
import { refreshProgression } from "../progression/progression-queries.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import { ResultNews } from "./result-news.tsx";
import { nextReadMs, RESULT_TIMEOUT_MS } from "./result-schedule.ts";

const LINK = "inline-flex min-h-11 items-center underline";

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

  const queryClient = useQueryClient();
  const isDecided = isFinal(session);
  useEffect(() => {
    if (!isDecided) return;
    // A new level can bring beads and a booster.
    void refreshWallet(queryClient);
    void refreshBoosters(queryClient);
    void refreshProgression(queryClient);
    // Progress shows on the page of the rewards, also if nothing was completed.
    void refreshQuests(queryClient);
  }, [isDecided, queryClient]);

  const waiting = isLate ? texts.late : texts.waiting;
  return (
    <>
      <GameNumbers result={session?.result ?? result} />
      <div aria-live="polite">
        {session !== undefined && isFinal(session) ? (
          <SessionWorth session={session} />
        ) : (
          <p>{waiting}</p>
        )}
      </div>
      {session?.state === "settled" && (
        <ResultNews sessionId={sessionId} chargedAt={session.chargedAt} />
      )}
    </>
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
        <Link to="/sign-in" search={{ to: signInTo }} className={LINK}>
          {texts.signIn}
        </Link>
      )}
    </>
  );
}
