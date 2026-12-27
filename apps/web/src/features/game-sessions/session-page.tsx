import type { GameSession } from "@knit-arcade/contracts";
import { BUTTON_LOOK } from "@knit-arcade/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { continueStateTexts, sessionPageTexts } from "../../texts/game-sessions.ts";
import { headTexts } from "../../texts/heads.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { isFinal, sessionPageQuery } from "./session-queries.ts";
import { Fact, Facts, SessionResult } from "./session-result.tsx";
import { useStateText } from "./use-state-text.ts";

const LINES = 10;
const LINK = "inline-flex min-h-11 items-center self-start underline";

/** One paid session: what it cost, how it ended, and what came back. */
export function SessionPage({ id }: { readonly id: string }): ReactElement {
  const texts = useTexts(sessionPageTexts);
  const heads = useTexts(headTexts);
  const query = useQuery(sessionPageQuery({ id, language: useLanguage() }));
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold wrap-anywhere">
        {query.data?.game.title ?? heads.session}
      </h1>
      <LoadedSection title={texts.details} query={query} lines={LINES}>
        {(session) => <Details session={session} />}
      </LoadedSection>
      <Link to="/sessions" className={LINK}>
        {texts.all}
      </Link>
    </div>
  );
}

function Details({ session }: { readonly session: GameSession }): ReactElement {
  const texts = useTexts(sessionPageTexts);
  const language = useLanguage();
  const state = useStateText(session);
  const { game, chargedAt, endedAt, stake, tournamentId } = session;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xl font-bold">{state}</p>
      <Facts>
        <Fact name={texts.began}>
          <Instant value={chargedAt} />
        </Fact>
        {endedAt !== null && (
          <Fact name={texts.ended}>
            <Instant value={endedAt} />
          </Fact>
        )}
        <Fact name={texts.stake}>{describeAmount(stake, "beads", language)}</Fact>
        <Fact name={texts.continues}>
          <Continues session={session} />
        </Fact>
      </Facts>
      {tournamentId !== null && <p>{texts.tournament}</p>}
      {isFinal(session) ? (
        <>
          <SessionResult session={session} />
          <Link to="/games/$gameId" params={{ gameId: game.id }} className={LINK}>
            {texts.again}
          </Link>
        </>
      ) : (
        <>
          <p>{texts.openOne}</p>
          <Link
            to="/play/$gameId"
            params={{ gameId: game.id }}
            className={`${BUTTON_LOOK} self-start`}
          >
            {texts.resume}
          </Link>
        </>
      )}
    </div>
  );
}

function Continues({
  session: { continues },
}: {
  readonly session: Pick<GameSession, "continues">;
}): ReactElement {
  const texts = useTexts(sessionPageTexts);
  const states = useTexts(continueStateTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  if (continues.length === 0) return <>{texts.noContinues}</>;
  return (
    <ul>
      {continues.map((bought) => (
        <li key={bought.number}>
          {texts.continueOf(number(bought.number), describeAmount(bought.price, "beads", language))}
          {", "}
          {states[bought.state]}
        </li>
      ))}
    </ul>
  );
}
