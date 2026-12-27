import { Link } from "@tanstack/react-router";
import { type ReactElement, useId } from "react";

import { loyaltyRuleTexts } from "../../texts/loyalty.ts";
import { useTexts } from "../language/texts.ts";

/** What earns stitches and what they are good for. It needs no answer of the platform, so it is always there. */
// [impl:loyalty/fr-015#1]
export function Rules(): ReactElement {
  const texts = useTexts(loyaltyRuleTexts);
  const headingId = useId();
  const uses = [
    { to: "/shop", text: texts.shop },
    { to: "/wallet", text: texts.exchange },
    { to: "/rewards", text: texts.calendar },
  ] as const;
  return (
    <section aria-labelledby={headingId} className="flex max-w-[70ch] flex-col gap-4">
      <h2 id={headingId} className="text-xl font-bold">
        {texts.title}
      </h2>
      <ul className="flex list-disc flex-col gap-2 pl-6">
        <li>{texts.spend}</li>
        <li>{texts.activeDay}</li>
        <li>{texts.tournament}</li>
        <li>{texts.rounding}</li>
        <li>{texts.nothing}</li>
        <li>{texts.noExpiry}</li>
      </ul>
      <div>
        <p>{texts.uses}</p>
        <ul className="flex flex-wrap gap-x-6">
          {uses.map(({ to, text }) => (
            <li key={to}>
              <Link to={to} className="inline-flex min-h-11 items-center underline">
                {text}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
