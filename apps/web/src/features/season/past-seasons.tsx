import type { SeasonAnswer, SeasonResults } from "@knit-arcade/contracts";
import { Button, SectionState } from "@knit-arcade/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useId, useState } from "react";

import { pastSeasonsTexts } from "../../texts/season.ts";
import { useAccount, type Visitor } from "../account/account-query.ts";
import { Section } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { askPastSeasons, pastSeasonsQuery } from "./season-query.ts";

interface PastSeasonsProps {
  readonly visitor: Visitor;
  /** The season before the running one, if it is known. */
  readonly previous: SeasonAnswer["previous"] | undefined;
}

/** What a player reached before. Nothing is asked for a guest. */
export function PastSeasons({ visitor, previous }: PastSeasonsProps): ReactElement {
  // During a failure, nobody knows who looks at the page. The answer to the request will tell.
  if (visitor.status === "unavailable") return <Results previous={previous} />;
  return <KnownVisitor initial={visitor.account} previous={previous} />;
}

function KnownVisitor({
  initial,
  previous,
}: Pick<PastSeasonsProps, "previous"> & {
  readonly initial: Parameters<typeof useAccount>[0];
}): ReactElement {
  return useAccount(initial) === null ? <Invitation /> : <Results previous={previous} />;
}

function Invitation(): ReactElement {
  const texts = useTexts(pastSeasonsTexts);
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="text-xl font-bold">
        {texts.title}
      </h2>
      <SectionState mood="happy" text={texts.guest}>
        <Link
          to="/sign-in"
          search={{ to: "/season" }}
          className="inline-flex min-h-11 items-center underline"
        >
          {texts.signIn}
        </Link>
      </SectionState>
    </section>
  );
}

function Results({ previous }: Pick<PastSeasonsProps, "previous">): ReactElement {
  const texts = useTexts(pastSeasonsTexts);
  const language = useLanguage();
  // The last season of each page that lies before the open one.
  const [befores, setBefores] = useState<readonly string[]>([]);
  const before = befores.at(-1);
  const counting =
    previous?.state === "closing"
      ? texts.counting(previous.name ?? formatsFor(language).season(previous.id))
      : undefined;
  return (
    <div className="flex flex-col gap-4">
      <Section
        title={texts.title}
        queryKey={pastSeasonsQuery(language, before).queryKey}
        load={(signal) => askPastSeasons(language, before, signal)}
        lines={6}
        isEmpty={({ results }) => results.length === 0}
        empty={{ text: counting ?? texts.none }}
      >
        {({ results }) => (
          <>
            {counting !== undefined && <p>{counting}</p>}
            <ol className="flex flex-col gap-4">
              {results.map((result) => (
                <li key={result.seasonId}>
                  <Result result={result} />
                </li>
              ))}
            </ol>
          </>
        )}
      </Section>
      <Pages befores={befores} onChange={setBefores} />
    </div>
  );
}

function Result({ result }: { readonly result: SeasonResults["results"][number] }): ReactElement {
  const texts = useTexts(pastSeasonsTexts);
  const { number, season } = formatsFor(useLanguage());
  const { seasonId, name, level, xp, place, nextMultiplier } = result;
  const facts = [
    [texts.level, number(level)],
    [texts.xp, number(xp)],
    [texts.place, place === null ? texts.noPlace : number(place)],
    [texts.multiplier, texts.factor(number(nextMultiplier / 1000))],
  ] as const;
  return (
    <article className="stitched rounded-patch bg-linen flex flex-col gap-2 p-4">
      <h3 className="text-lg font-bold wrap-anywhere">{name ?? season(seasonId)}</h3>
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {facts.map(([title, value]) => (
          <div key={title}>
            <dt className="text-bark text-sm">{title}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <Link
        to="/rankings"
        search={{ season: seasonId }}
        aria-label={`${texts.ranking}: ${name ?? season(seasonId)}`}
        className="inline-flex min-h-11 items-center self-start underline"
      >
        {texts.ranking}
      </Link>
    </article>
  );
}

interface PagesProps {
  readonly befores: readonly string[];
  readonly onChange: (befores: readonly string[]) => void;
}

/** Both buttons stay where they are, so that the focus is not lost when a page changes. */
function Pages({ befores, onChange }: PagesProps): ReactElement | null {
  const texts = useTexts(pastSeasonsTexts);
  const language = useLanguage();
  // The section above asks. This only looks at its answer.
  const { data: page } = useQuery({
    ...pastSeasonsQuery(language, befores.at(-1)),
    enabled: false,
  });
  const next = page?.nextBefore ?? null;
  if (befores.length === 0 && next === null) return null;
  return (
    <nav aria-label={texts.pages} className="flex flex-wrap gap-4">
      <Button
        aria-disabled={befores.length === 0}
        onClick={() => {
          if (befores.length > 0) onChange(befores.slice(0, -1));
        }}
      >
        {texts.newer}
      </Button>
      <Button
        aria-disabled={next === null}
        onClick={() => {
          if (next !== null) onChange([...befores, next]);
        }}
      >
        {texts.older}
      </Button>
    </nav>
  );
}
