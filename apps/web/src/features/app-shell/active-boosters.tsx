import { type Boosters, boosterKindSchema } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useEffect, useState } from "react";

import { accountLinkTexts } from "../../texts/account.ts";
import { boostersQuery, refreshBoosters } from "../calendar/calendar-queries.ts";
import { useReloadAt } from "../calendar/use-reload-at.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { remainingSeconds } from "./remaining-time.ts";
import { useRefreshOnReturn } from "./use-refresh-on-return.ts";

const TICK_MS = 30_000;

/** When each answer arrived, by the steady clock of the page. */
const arrivals = new WeakMap<Boosters, number>();

function readArrival(answer: Boosters): number {
  const known = arrivals.get(answer);
  if (known !== undefined) return known;
  const now = performance.now();
  arrivals.set(answer, now);
  return now;
}

/** What is boosted and for how long, in the header. Nothing without a booster. */
export function ActiveBoosters({
  initial,
}: {
  readonly initial: Boosters | undefined;
}): ReactElement | null {
  const texts = useTexts(accountLinkTexts);
  const query = useQuery({
    ...boostersQuery,
    ...(initial !== undefined && { initialData: initial }),
    refetchOnMount: false,
  });
  useReloadAt(query, ({ xp, loyalty }) => [xp?.endsAt, loyalty?.endsAt]);
  useRefreshOnReturn(refreshBoosters);
  const { data, error } = query;
  if (error !== null) return <span>{texts.boostersUnavailable}</span>;
  // Each answer starts a count of its own.
  return data === undefined ? null : <Countdowns key={data.now} boosters={data} />;
}

function Countdowns({ boosters }: { readonly boosters: Boosters }): ReactElement | null {
  const texts = useTexts(accountLinkTexts);
  const { duration } = formatsFor(useLanguage());
  // The server and the first frame in the browser show the same.
  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    const arrival = readArrival(boosters);
    const tick = (): void => setElapsedMs(performance.now() - arrival);
    tick();
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, [boosters]);

  const active = boosterKindSchema.options.flatMap((kind) => {
    const endsAt = boosters[kind]?.endsAt;
    if (endsAt === undefined) return [];
    const seconds = remainingSeconds({ endsAt, now: boosters.now, elapsedMs });
    return seconds > 0 ? [{ kind, seconds }] : [];
  });
  if (active.length === 0) return null;
  return (
    <ul
      aria-label={texts.boosters}
      // On a phone, a row of their own.
      className="flex flex-wrap justify-end gap-x-4 tabular-nums max-[480px]:order-last max-[480px]:basis-full"
    >
      {active.map(({ kind, seconds }) => (
        <li key={kind}>{texts[kind](duration(seconds))}</li>
      ))}
    </ul>
  );
}
