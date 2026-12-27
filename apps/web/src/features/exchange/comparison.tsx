import type { ExchangeState } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useId } from "react";

import { comparisonTexts } from "../../texts/exchange.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { LINK, Rarity } from "../shop/item-parts.tsx";
import { describeAmount } from "../wallet/amounts.ts";

const CELL = "border-seam border-b border-dashed py-2 pr-3 text-left align-top";

/** What the stitches are worth elsewhere, before somebody gives them away for good. */
// [impl:currency-exchange/fr-011#1]
export function Comparison({ comparison }: Pick<ExchangeState, "comparison">): ReactElement {
  const texts = useTexts(comparisonTexts);
  const language = useLanguage();
  const titleId = useId();
  return (
    <div className="flex flex-col items-start gap-2">
      <h3 id={titleId} className="text-lg font-bold">
        {texts.title}
      </h3>
      <p className="text-bark">{texts.hint}</p>
      <table aria-labelledby={titleId} className="w-full max-w-lg">
        <thead>
          <tr>
            {[texts.item, texts.price, texts.worth].map((name) => (
              <th key={name} scope="col" className={CELL}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparison.map(({ rarity, stitches, beads }) => (
            <tr key={rarity}>
              <th scope="row" className={`${CELL} font-normal`}>
                <Rarity rarity={rarity} />
              </th>
              <td className={CELL}>{describeAmount(stitches, "stitches", language)}</td>
              <td className={CELL}>{describeAmount(beads, "beads", language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Link to="/shop" className={LINK}>
        {texts.shop}
      </Link>
    </div>
  );
}
