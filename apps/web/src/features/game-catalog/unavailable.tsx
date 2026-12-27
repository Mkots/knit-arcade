import { BUTTON_LOOK, SectionState } from "@knit-arcade/ui";
import { useLocation } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { catalogTexts } from "../../texts/games.ts";
import { destinationTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";

/** A whole page whose content cannot be read. The way to try again also works without scripts. */
export function Unavailable({ text }: { readonly text: string }): ReactElement {
  const { games } = useTexts(destinationTexts);
  const { retry } = useTexts(catalogTexts);
  const address = useLocation({ select: ({ publicHref }) => publicHref });
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{games}</h1>
      <SectionState mood="sad" text={text}>
        <a href={address} className={BUTTON_LOOK}>
          {retry}
        </a>
      </SectionState>
    </div>
  );
}
