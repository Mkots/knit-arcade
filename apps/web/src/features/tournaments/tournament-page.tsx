import type { Tournament } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import {
  tournamentPageTexts,
  tournamentRuleTexts,
  tournamentTexts,
} from "../../texts/tournaments.ts";
import { usePassedTime } from "../app-shell/use-passed-time.ts";
import { useReloadAt } from "../calendar/use-reload-at.ts";
import { LaunchPanel } from "../game-catalog/launch-panel.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeTimeLeft } from "../season/time-left.ts";
import { Fact, FACTS, SharedFacts } from "./facts.tsx";
import { OwnEntry } from "./own-entry.tsx";
import { tournamentQuery } from "./requests.ts";
import { Rules } from "./rules.tsx";
import { Standings } from "./standings-table.tsx";

/** So often the standings are read while somebody looks at them. */
const REPEAT_MS = 10_000;

interface TournamentPageProps {
  /** What the page began with. */
  readonly initial: Tournament;
}

/** Everything about one tournament, for guests and players, whenever it is. */
// [impl:tournaments/fr-019#1]
export function TournamentPage({ initial }: TournamentPageProps): ReactElement {
  const texts = useTexts(tournamentPageTexts);
  const query = useQuery({
    ...tournamentQuery(initial.id, useLanguage()),
    initialData: initial,
    refetchOnMount: false,
    // The loader brings the next one.
    gcTime: 0,
    refetchInterval: ({ state: { data } }) => (isLive(data ?? initial) ? REPEAT_MS : false),
  });
  useReloadAt(query, ({ now, startsAt, endsAt }) =>
    [startsAt, endsAt].filter((instant) => Date.parse(instant) > Date.parse(now)),
  );
  const tournament = query.data;
  const { name, description, picture, state, cancelReason, standings } = tournament;
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold wrap-anywhere">{name}</h1>
      {query.error !== null && <p>{texts.outdated}</p>}
      {picture !== null && (
        <img
          src={picture.url}
          width={picture.width}
          height={picture.height}
          alt={picture.alt ?? ""}
          className="rounded-patch h-auto max-h-80 w-full max-w-2xl object-cover"
        />
      )}
      {description !== null && <p className="max-w-[70ch] wrap-anywhere">{description}</p>}
      {cancelReason !== null && <p className="font-bold">{texts[cancelReason]}</p>}
      {state === "closing" && <p className="font-bold">{texts.closing}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Facts tournament={tournament} />
        <OwnEntry tournament={tournament} />
      </div>
      <RulesSection />
      <Attempts tournament={tournament} />
      {standings !== null && <Standings standings={standings} />}
      <Link to="/tournaments" className="inline-flex min-h-11 items-center underline">
        {texts.all}
      </Link>
    </div>
  );
}

const isLive = ({ state }: Tournament): boolean => state === "running" || state === "closing";

function Facts({ tournament }: { readonly tournament: Tournament }): ReactElement {
  const texts = useTexts(tournamentTexts);
  const page = useTexts(tournamentPageTexts);
  const { kind, state, games, now, startsAt, endsAt } = tournament;
  return (
    <section aria-label={page.facts} className="flex flex-col gap-2">
      <p className="text-bark">{texts[kind]}</p>
      <dl className={FACTS}>
        <Fact name={texts.state}>{texts[state]}</Fact>
        {state === "scheduled" && (
          <Fact name={page.startsIn}>
            <Countdown now={now} until={startsAt} />
          </Fact>
        )}
        {state === "running" && (
          <Fact name={page.endsIn}>
            <Countdown now={now} until={endsAt} />
          </Fact>
        )}
        <Fact name={texts.games}>
          <ul>
            {games.map(({ id, title, offered }) => (
              <li key={id}>
                {offered ? (
                  <Link
                    to="/games/$gameId"
                    params={{ gameId: id }}
                    className="inline-flex min-h-11 items-center underline"
                  >
                    {title}
                  </Link>
                ) : (
                  `${title} (${page.withdrawnGame})`
                )}
              </li>
            ))}
          </ul>
        </Fact>
        <SharedFacts tournament={tournament} />
      </dl>
    </section>
  );
}

/** It is no live region, so no change of it is announced. */
function Countdown({ now, until }: { readonly now: string; readonly until: string }): ReactElement {
  const left = Date.parse(until) - Date.parse(now) - usePassedTime(now);
  return <>{describeTimeLeft(useLanguage(), left / 1000)}</>;
}

function RulesSection(): ReactElement {
  const { title } = useTexts(tournamentRuleTexts);
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">{title}</h2>
      <Rules />
    </section>
  );
}

/** A player with an entry starts attempts here. A stake that is chosen elsewhere does not count. */
function Attempts({ tournament }: { readonly tournament: Tournament }): ReactElement | null {
  const { id, state, mine, games } = tournament;
  if (state !== "running" || mine === null) return null;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {games
        .filter(({ offered }) => offered)
        .map((game) => (
          <LaunchPanel key={game.id} game={game} tournamentId={id} />
        ))}
    </div>
  );
}
