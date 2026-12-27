import type { LoyaltyGrant } from "@knit-arcade/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loyaltyGrantTexts } from "../../texts/loyalty.ts";
import { PagedList } from "../app-shell/paged-list.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { grantsQuery } from "./loyalty-queries.ts";

export function Grants(): ReactElement {
  const texts = useTexts(loyaltyGrantTexts);
  const query = useInfiniteQuery(grantsQuery);
  return (
    <LoadedSection
      title={texts.title}
      query={query}
      lines={12}
      isEmpty={({ pages }) => pages.every(({ grants }) => grants.length === 0)}
      empty={{
        text: texts.none,
        step: (
          <Link to="/games" className="inline-flex min-h-11 items-center underline">
            {texts.toGames}
          </Link>
        ),
      }}
    >
      {({ pages }) => (
        <PagedList
          items={pages.flatMap(({ grants }) => grants)}
          keyOf={({ id }) => id}
          query={query}
        >
          {(grant) => <Grant grant={grant} />}
        </PagedList>
      )}
    </LoadedSection>
  );
}

/** Everything is said in words and in the order of the calculation, so no sign and no color has to be understood. */
// [impl:loyalty/fr-018#1]
function Grant({ grant }: { readonly grant: LoyaltyGrant }): ReactElement {
  const texts = useTexts(loyaltyGrantTexts);
  const language = useLanguage();
  const { cause, referenceId, decidedAt, amount, provisional, correction } = grant;
  const total = amount + (correction?.amount ?? 0);
  return (
    <>
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <h3 className="font-bold">
          {texts[cause]}
          {provisional && (
            <span className="rounded-mark border-seam ml-2 border px-2 text-sm">
              {texts.provisional}
            </span>
          )}
        </h3>
        <p>{useCalculation(grant)}</p>
        {provisional && <p className="text-bark text-sm">{texts.provisionalReason}</p>}
        {correction !== null && <Correction correction={correction} total={total} />}
        <p className="text-bark text-sm">
          <Instant value={decidedAt} />
        </p>
        {cause !== "tournament_entry" && (
          <Link
            to="/sessions/$sessionId"
            params={{ sessionId: referenceId }}
            className="inline-flex min-h-11 items-center self-start underline"
          >
            {texts.toSession}
          </Link>
        )}
      </div>
      <p className="font-bold tabular-nums">{describeAmount(total, "stitches", language)}</p>
    </>
  );
}

/** Such as "Spent: 75 beads, season multiplier × 1.1, booster × 1.5, result: 123 stitches". */
function useCalculation({ cause, base, multiplier, booster, amount }: LoyaltyGrant): string {
  const texts = useTexts(loyaltyGrantTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const currency = cause === "active_day" ? "stitches" : "beads";
  return [
    texts[`base_${cause}`](describeAmount(base, currency, language)),
    texts.multiplier(number(multiplier / 1000)),
    // It never counts for the other causes, so its absence would only raise a question there.
    ...(cause === "session" ? [texts.booster(number(booster / 1000))] : []),
    texts.result(describeAmount(amount, "stitches", language)),
  ].join(", ");
}

function Correction({
  correction: { multiplier, amount },
  total,
}: {
  readonly correction: NonNullable<LoyaltyGrant["correction"]>;
  readonly total: number;
}): ReactElement {
  const texts = useTexts(loyaltyGrantTexts);
  const language = useLanguage();
  const factor = formatsFor(language).number(multiplier / 1000);
  const stitches = (value: number): string => describeAmount(value, "stitches", language);
  return (
    <p>
      {amount === 0
        ? texts.noCorrection(factor)
        : texts.correction(factor, stitches(amount), stitches(total))}
    </p>
  );
}
