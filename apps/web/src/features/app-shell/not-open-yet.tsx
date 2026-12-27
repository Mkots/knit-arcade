import { SectionState } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { destinationTexts, pageTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import type { DestinationId } from "./destinations.ts";

/** Holds the place of a destination until its feature brings the page. */
export function NotOpenYet({ part }: { readonly part: DestinationId }): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(pageTexts);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{names[part]}</h1>
      <SectionState mood="sleeping" text={texts.notOpenYet} />
    </div>
  );
}
