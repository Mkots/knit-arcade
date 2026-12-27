import type { GameSession } from "@knit-arcade/contracts";
import { BUTTON_LOOK } from "@knit-arcade/ui";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { sessionPageTexts, worthTexts } from "../../texts/game-sessions.ts";
import { headTexts } from "../../texts/heads.ts";
import { PagedList } from "../app-shell/paged-list.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { endedSessionsQuery } from "./session-queries.ts";
import { useStateText } from "./use-state-text.ts";

const LINES = 12;

export function SessionHistory(): ReactElement {
  const texts = useTexts(sessionPageTexts);
  const query = useInfiniteQuery(endedSessionsQuery(useLanguage()));
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{useTexts(headTexts).sessions}</h1>
      <p className="text-bark max-w-[70ch]">{texts.intro}</p>
      <LoadedSection
        title={texts.list}
        query={query}
        lines={LINES}
        isEmpty={({ pages }) => pages.every(({ sessions }) => sessions.length === 0)}
        empty={{
          text: texts.empty,
          step: (
            <Link to="/games" className={BUTTON_LOOK}>
              {texts.games}
            </Link>
          ),
        }}
      >
        {({ pages }) => (
          <PagedList
            items={pages.flatMap(({ sessions }) => sessions)}
            keyOf={({ id }) => id}
            query={query}
          >
            {(session) => <Entry session={session} />}
          </PagedList>
        )}
      </LoadedSection>
    </div>
  );
}

function Entry({ session }: { readonly session: GameSession }): ReactElement {
  const texts = useTexts(sessionPageTexts);
  const worth = useTexts(worthTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const state = useStateText(session);
  const { id, game, stake, chargedAt, continues, result } = session;
  const beads = (amount: number): string => describeAmount(amount, "beads", language);
  return (
    <>
      <div className="min-w-0">
        <Link
          to="/sessions/$sessionId"
          params={{ sessionId: id }}
          className="inline-flex min-h-11 items-center font-bold wrap-anywhere underline"
        >
          {game.title}
        </Link>
        <p className="text-bark text-sm">
          <Instant value={chargedAt} />
        </p>
      </div>
      <div className="flex flex-col gap-1 text-right">
        <p className="font-bold">{state}</p>
        <p className="text-sm">{texts.fact(texts.stake, beads(stake))}</p>
        {continues.length > 0 && (
          <p className="text-sm">{texts.fact(texts.continues, number(continues.length))}</p>
        )}
        {result !== null && (
          <p className="text-sm">{texts.fact(worth.payout, beads(result.payout))}</p>
        )}
      </div>
    </>
  );
}
