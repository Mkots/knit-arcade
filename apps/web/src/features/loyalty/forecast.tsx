import type { Loyalty } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { loyaltyForecastTexts } from "../../texts/loyalty.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { PlatformError } from "../gateway/ask-platform.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { loyaltyQuery } from "./loyalty-queries.ts";

type Available = Extract<Loyalty["forecast"], { status: "available" }>;

/** The platform answers without a forecast if it cannot read the level. For the section this is a failure like any other. */
function useForecast() {
  const { data, error, isFetching, refetch } = useQuery(loyaltyQuery);
  const forecast = data?.forecast;
  const isMissing = forecast?.status === "unavailable";
  return {
    data: forecast?.status === "available" ? forecast : undefined,
    error: error ?? (isMissing ? new PlatformError("unavailable") : null),
    isFetching,
    refetch,
  };
}

export function Forecast(): ReactElement {
  const texts = useTexts(loyaltyForecastTexts);
  return (
    <LoadedSection title={texts.title} query={useForecast()} lines={3} hidesOutdated>
      {(forecast) => <Words {...forecast} />}
    </LoadedSection>
  );
}

function Words({ level, permille, largest }: Available): ReactElement {
  const texts = useTexts(loyaltyForecastTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <p className="max-w-[70ch]">
      <strong>{texts.forecast(number(level), number(permille / 1000))}</strong>{" "}
      {largest ? texts.largest : texts.canRise}
    </p>
  );
}
