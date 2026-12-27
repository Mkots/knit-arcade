import type { ReactElement } from "react";

import { headTexts } from "../../texts/heads.ts";
import { loyaltyTexts } from "../../texts/loyalty.ts";
import { useTexts } from "../language/texts.ts";
import { Forecast } from "./forecast.tsx";
import { Grants } from "./grants.tsx";
import { Overview } from "./overview.tsx";
import { Rules } from "./rules.tsx";

/** Each section loads and fails alone, and the rules are there in any case. */
// [impl:loyalty/fr-016#1]
export function LoyaltyPage(): ReactElement {
  const texts = useTexts(loyaltyTexts);
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{useTexts(headTexts).loyalty}</h1>
      <p className="max-w-[70ch]">{texts.introduction}</p>
      <Overview />
      <Forecast />
      <Grants />
      <Rules />
    </div>
  );
}
