import type { SeasonAnswer } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useId } from "react";

import { seasonTexts } from "../../texts/season.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { seasonQuery } from "./season-query.ts";
import { describeTimeLeft, useTimeLeft } from "./time-left.ts";

/** Everything that a visitor should know before the season ends. */
// [impl:seasons/fr-018#1]
export function RunningSeason({
  initial,
}: {
  /** What the server has read for this page. The browser still asks again as soon as the page has started. */
  readonly initial: SeasonAnswer | undefined;
}): ReactElement {
  const texts = useTexts(seasonTexts);
  const query = useQuery({
    ...seasonQuery(useLanguage()),
    ...(initial !== undefined && { initialData: initial }),
  });
  return (
    <LoadedSection title={texts.running} query={query} lines={16}>
      {(answer) => <Details answer={answer} />}
    </LoadedSection>
  );
}

function Details({ answer: { now, season } }: { readonly answer: SeasonAnswer }): ReactElement {
  const texts = useTexts(seasonTexts);
  const language = useLanguage();
  const left = useTimeLeft({ now, endsAt: season.endsAt });
  return (
    <div className="flex flex-col gap-6">
      <div
        data-season={season.theme}
        className="stitched rounded-patch bg-season-soft shadow-patch flex flex-col gap-4 p-6"
      >
        <p className="text-season text-2xl font-bold wrap-anywhere">
          {season.name ?? formatsFor(language).season(season.id)}
        </p>
        {season.description !== null && (
          <p className="max-w-[70ch] wrap-anywhere">{season.description}</p>
        )}
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
          <dt className="font-bold">{texts.left}</dt>
          <dd>{describeTimeLeft(language, left)}</dd>
          <dt className="font-bold">{texts.ends}</dt>
          <dd>
            <Instant value={season.endsAt} isEnd />
          </dd>
        </dl>
        <p className="text-sm">{texts.boundary}</p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <List
          title={texts.restarts}
          entries={[texts.restartsLevel, texts.restartsXp, texts.restartsPlace]}
        />
        <List
          title={texts.stays}
          entries={[
            texts.staysCurrency,
            texts.staysItems,
            texts.staysAchievements,
            texts.staysGames,
            texts.staysBoosters,
          ]}
        />
      </div>
    </div>
  );
}

function List({
  title,
  entries,
}: {
  readonly title: string;
  readonly entries: readonly string[];
}): ReactElement {
  const headingId = useId();
  return (
    <div className="flex flex-col gap-2">
      <h3 id={headingId} className="text-lg font-bold">
        {title}
      </h3>
      <ul aria-labelledby={headingId} className="list-disc pl-6">
        {entries.map((entry) => (
          <li key={entry}>{entry}</li>
        ))}
      </ul>
    </div>
  );
}
