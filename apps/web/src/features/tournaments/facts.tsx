import type { TournamentSummary } from "@knit-arcade/contracts";
import type { ReactElement, ReactNode } from "react";

import { tournamentTexts } from "../../texts/tournaments.ts";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";

/** Names and values in two columns, which become one where there is no room. */
export const FACTS = "xs:grid-cols-[auto_1fr] grid gap-x-6 gap-y-1";

export function Fact({
  name,
  children,
}: {
  readonly name: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <>
      <dt className="font-bold">{name}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </>
  );
}

/** What the list and the page say about every tournament. */
export function SharedFacts({
  tournament,
}: {
  readonly tournament: TournamentSummary;
}): ReactElement {
  const texts = useTexts(tournamentTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { startsAt, endsAt, entryBeads, poolBeads, participants, prizes, state } = tournament;
  return (
    <>
      <Fact name={texts.starts}>
        <Instant value={startsAt} />
      </Fact>
      <Fact name={texts.ends}>
        <Instant value={endsAt} isEnd />
      </Fact>
      <Fact name={texts.entry}>{describeAmount(entryBeads, "beads", language)}</Fact>
      <Fact name={texts.participants}>{number(participants)}</Fact>
      <Fact name={texts.pool}>{describeAmount(poolBeads, "beads", language)}</Fact>
      {state !== "cancelled" && (
        <Fact name={texts.prizes}>
          {prizes === null ? texts.noPrizes : <Prizes prizes={prizes} />}
        </Fact>
      )}
    </>
  );
}

function Prizes({
  prizes,
}: {
  readonly prizes: NonNullable<TournamentSummary["prizes"]>;
}): ReactElement {
  const texts = useTexts(tournamentTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const places = prizes.map((prize, index) => ({ place: index + 1, prize }));
  return (
    <ol className="flex flex-wrap gap-x-4">
      {places.map(({ place, prize }) => (
        <li key={place}>{texts.place(number(place), describeAmount(prize, "beads", language))}</li>
      ))}
    </ol>
  );
}
