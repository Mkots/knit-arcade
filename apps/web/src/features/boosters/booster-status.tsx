import { type Boosters, boosterKindSchema } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { boosterTexts } from "../../texts/rewards.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { boostersQuery } from "../calendar/calendar-queries.ts";
import { useReloadAt } from "../calendar/use-reload-at.ts";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";

interface BoosterStatusProps {
  /** What the server read for the first view of the page. */
  readonly initial: Boosters | undefined;
}

/** What is boosted now and until when, for each kind. */
// [impl:daily-rewards/fr-016#1]
export function BoosterStatus({ initial }: BoosterStatusProps): ReactElement {
  const texts = useTexts(boosterTexts);
  const { number } = formatsFor(useLanguage());
  const query = useQuery({
    ...boostersQuery,
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  useReloadAt(query, ({ xp, loyalty }) => [xp?.endsAt, loyalty?.endsAt]);
  return (
    <LoadedSection title={texts.title} query={query} lines={4} hidesOutdated>
      {(boosters) => (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {boosterKindSchema.options.map((kind) => {
              const active = boosters[kind];
              return (
                <div key={kind} className="col-span-2 grid grid-cols-subgrid">
                  <dt className="font-bold">{texts[kind]}</dt>
                  <dd>
                    {active === null ? (
                      texts.inactive
                    ) : (
                      <>
                        {texts.active(number(boosters.permille / 1000))}{" "}
                        <Instant value={active.endsAt} />
                      </>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="text-bark max-w-[70ch]">{texts.rule}</p>
        </>
      )}
    </LoadedSection>
  );
}
