import type { TournamentListState, TournamentSummary } from "@knit-arcade/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { destinationTexts } from "../../texts/shell.ts";
import { tournamentListTexts, tournamentTexts } from "../../texts/tournaments.ts";
import { PagedList } from "../app-shell/paged-list.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { Fact, FACTS, SharedFacts } from "./facts.tsx";
import { type InitialLists, listQuery } from "./requests.ts";

const LINES = 6;
/** So often an open page looks for tournaments that have started or ended. */
const REPEAT_MS = 60_000;

/** All tournaments. Each section asks for itself and fails alone. */
export function TournamentLists({ initial }: { readonly initial: InitialLists }): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(tournamentListTexts);
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{names.tournaments}</h1>
      <ListSection state="running" initial={initial} empty={texts.noRunning} />
      <ListSection state="closing" initial={initial} />
      <ListSection state="scheduled" initial={initial} empty={texts.noScheduled} />
      <ListSection state="ended" initial={initial} empty={texts.noEnded} />
    </div>
  );
}

interface ListSectionProps {
  readonly state: TournamentListState;
  readonly initial: InitialLists;
  /** Without it, the section is left out if it has no tournament. */
  readonly empty?: string;
}

function ListSection({ state, initial, empty }: ListSectionProps): ReactElement {
  const texts = useTexts(tournamentListTexts);
  const query = useInfiniteQuery({
    ...listQuery(state, useLanguage(), initial[state]),
    refetchInterval: REPEAT_MS,
  });
  return (
    <LoadedSection
      title={texts[state]}
      query={query}
      lines={LINES}
      isEmpty={({ pages }) => pages.every(({ tournaments }) => tournaments.length === 0)}
      empty={empty === undefined ? "left_out" : { text: empty }}
    >
      {({ pages }) => (
        <PagedList
          items={pages.flatMap(({ tournaments }) => tournaments)}
          keyOf={({ id }) => id}
          query={query}
        >
          {(tournament) => <Entry tournament={tournament} />}
        </PagedList>
      )}
    </LoadedSection>
  );
}

function Entry({ tournament }: { readonly tournament: TournamentSummary }): ReactElement {
  const { id, name, kind, state, games, entered } = tournament;
  const texts = useTexts(tournamentTexts);
  const list = useTexts(tournamentListTexts);
  return (
    <div className="flex w-full flex-col gap-1">
      <h3 className="text-lg font-bold">
        <Link
          to="/tournaments/$tournamentId"
          params={{ tournamentId: id }}
          className="inline-flex min-h-11 items-center wrap-anywhere underline"
        >
          {name}
        </Link>
      </h3>
      <p className="text-bark text-sm">{texts[kind]}</p>
      {entered === true && <p className="font-bold">{list.entered}</p>}
      <dl className={FACTS}>
        <Fact name={texts.state}>{texts[state]}</Fact>
        <Fact name={texts.games}>{games.map(({ title }) => title).join(", ")}</Fact>
        <SharedFacts tournament={tournament} />
      </dl>
    </div>
  );
}
