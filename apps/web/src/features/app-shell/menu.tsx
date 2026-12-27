import { MenuSymbol } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { DestinationLink } from "./destination-link.tsx";
import { MENU_DESTINATIONS } from "./destinations.ts";
import { closeMenu, PopoverMenu } from "./popover-menu.tsx";

/** The destinations that have no place in the bar. */
export function Menu(): ReactElement {
  const texts = useTexts(shellTexts);
  return (
    <div className="lg:hidden">
      <PopoverMenu name={texts.menu} symbol={<MenuSymbol />}>
        {MENU_DESTINATIONS.map((destination) => (
          <li key={destination.id}>
            <DestinationLink
              destination={destination}
              onFollow={closeMenu}
              className="rounded-mark flex min-h-11 items-center gap-3 border-l-4 px-4"
            />
          </li>
        ))}
      </PopoverMenu>
    </div>
  );
}
