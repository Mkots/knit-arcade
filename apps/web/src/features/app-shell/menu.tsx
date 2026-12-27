import { MenuSymbol } from "@knit-arcade/ui";
import { type ReactElement, useId, useRef } from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { DestinationLink } from "./destination-link.tsx";
import { MENU_DESTINATIONS } from "./destinations.ts";

/** The destinations that have no place in the bar. The browser opens and closes it, also without scripts. */
export function Menu(): ReactElement {
  const texts = useTexts(shellTexts);
  const list = useRef<HTMLElement>(null);
  const id = useId();
  return (
    <div className="lg:hidden">
      <button
        type="button"
        popoverTarget={id}
        className="rounded-patch border-seam bg-wool flex min-h-11 items-center gap-2 border px-4"
      >
        <MenuSymbol />
        {texts.menu}
      </button>
      <nav
        ref={list}
        id={id}
        popover="auto"
        aria-label={texts.menu}
        className="menu rounded-patch bg-linen border-seam text-ink shadow-patch open:animate-appear border p-2"
      >
        <ul>
          {MENU_DESTINATIONS.map((destination) => (
            <li key={destination.id}>
              <DestinationLink
                destination={destination}
                // The document stays, so the menu has to go.
                onFollow={() => list.current?.hidePopover()}
                className="rounded-mark flex min-h-11 items-center gap-3 border-l-4 px-4"
              />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
