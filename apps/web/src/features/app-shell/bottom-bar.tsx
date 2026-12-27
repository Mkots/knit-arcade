import type { ReactElement } from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { DestinationLink } from "./destination-link.tsx";
import { BAR_DESTINATIONS } from "./destinations.ts";

/** The navigation of small screens, within reach of a thumb. */
// [impl:app-shell/fr-004#1]
export function BottomBar(): ReactElement {
  const texts = useTexts(shellTexts);
  return (
    <nav
      aria-label={texts.navigation}
      className="bg-linen border-seam border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-2xl">
        {BAR_DESTINATIONS.map((destination) => (
          <li key={destination.id} className="flex-auto">
            <DestinationLink
              destination={destination}
              className="text-label flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 border-t-3 py-1"
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
