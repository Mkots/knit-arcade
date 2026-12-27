import { SidebarSymbol } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { changePreferences, usePreferences } from "../preferences/preferences.ts";
import { DestinationLink } from "./destination-link.tsx";
import { BAR_DESTINATIONS, MENU_DESTINATIONS } from "./destinations.ts";

const ENTRY = "group relative rounded-mark flex min-h-11 w-full items-center gap-3 border-l-4 px-3";
/** Collapsed, a name is only visible next to its symbol while that has the focus or the pointer. */
const NAME =
  "collapsed:sr-only collapsed:group-hover:sidebar-hint collapsed:group-focus-visible:sidebar-hint";

/** The navigation of large screens. */
// [impl:app-shell/fr-005#1]
export function Sidebar(): ReactElement {
  const texts = useTexts(shellTexts);
  const { sidebar } = usePreferences();
  const isOpen = sidebar === "open";
  return (
    <nav
      aria-label={texts.navigation}
      className="border-seam collapsed:w-18 relative z-10 hidden w-60 shrink-0 border-r lg:block"
    >
      <div className="sticky top-0 p-3">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => changePreferences({ sidebar: isOpen ? "collapsed" : "open" })}
          className={`${ENTRY} border-transparent`}
        >
          <SidebarSymbol />
          <span className={NAME}>{texts.collapse}</span>
        </button>
        <ul className="mt-2 flex flex-col gap-1">
          {[...BAR_DESTINATIONS, ...MENU_DESTINATIONS].map((destination) => (
            <li key={destination.id}>
              <DestinationLink destination={destination} className={ENTRY} nameClassName={NAME} />
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
