import type { Boosters, Loyalty, Wallet } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";

import { loyaltyOverviewTexts } from "../../texts/loyalty.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { boostersQuery } from "../calendar/calendar-queries.ts";
import { useReloadAt } from "../calendar/use-reload-at.ts";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { walletQuery } from "../wallet/wallet-query.ts";
import { loyaltyQuery } from "./loyalty-queries.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

interface Situation {
  readonly loyalty: Loyalty;
  readonly wallet: Wallet;
  readonly boosters: Boosters;
}

/** Three answers with one owner each. The section needs all of them, and repeats only what failed. */
function useSituation() {
  const loyalty = useQuery(loyaltyQuery);
  const wallet = useQuery(walletQuery);
  const boosters = useQuery(boostersQuery);
  // At the end of the day, the next one is open.
  useReloadAt(loyalty, ({ activeDay }) => [
    new Date(Date.parse(activeDay.day) + DAY_MS).toISOString(),
  ]);
  useReloadAt(boosters, (answer) => [answer.loyalty?.endsAt]);
  const queries = [loyalty, wallet, boosters];
  const data: Situation | undefined =
    loyalty.data && wallet.data && boosters.data
      ? { loyalty: loyalty.data, wallet: wallet.data, boosters: boosters.data }
      : undefined;
  return {
    data,
    error: queries.find(({ error }) => error !== null)?.error ?? null,
    isFetching: queries.some(({ isFetching }) => isFetching),
    refetch: () =>
      Promise.all(queries.filter(({ error }) => error !== null).map(({ refetch }) => refetch())),
  };
}

// [impl:loyalty/fr-012#1]
export function Overview(): ReactElement {
  const texts = useTexts(loyaltyOverviewTexts);
  return (
    <LoadedSection title={texts.title} query={useSituation()} lines={10} hidesOutdated>
      {(situation) => <Facts {...situation} />}
    </LoadedSection>
  );
}

function Facts({ loyalty, wallet, boosters }: Situation): ReactElement {
  const texts = useTexts(loyaltyOverviewTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { multiplier, activeDay } = loyalty;
  const booster = boosters.loyalty;
  const facts: readonly (readonly [string, ReactNode, ReactNode?])[] = [
    [texts.balance, describeAmount(wallet.stitches, "stitches", language)],
    [
      texts.multiplier,
      texts.factor(number(multiplier.permille / 1000)),
      <Reason key="reason" multiplier={multiplier} />,
    ],
    [
      texts.booster,
      booster === null ? (
        texts.boosterInactive
      ) : (
        <>
          {texts.boosterActive(number(boosters.permille / 1000))} <Instant value={booster.endsAt} />
        </>
      ),
    ],
    [texts.activeDay, activeDay.granted ? texts.activeDayGranted : texts.activeDayOpen],
  ];
  return (
    <dl className="flex flex-col gap-3">
      {facts.map(([name, value, reason]) => (
        <div key={name}>
          <dt className="text-bark">{name}</dt>
          <dd className="max-w-[70ch] font-bold">{value}</dd>
          {reason !== undefined && <dd className="max-w-[70ch]">{reason}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Reason({ multiplier }: Pick<Loyalty, "multiplier">): string {
  const texts = useTexts(loyaltyOverviewTexts);
  const { number, season } = formatsFor(useLanguage());
  const { seasonId, final, basedOn } = multiplier;
  if (!final) return texts.notFinal(season(seasonId));
  if (basedOn === null) return texts.withoutResult(season(seasonId));
  return texts.basedOn(season(seasonId), number(basedOn.level));
}
