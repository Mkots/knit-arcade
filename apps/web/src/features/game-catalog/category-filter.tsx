import type { GameList } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { catalogTexts } from "../../texts/games.ts";
import { useTexts } from "../language/texts.ts";

/** A link that is one of several choices. The present one has `aria-current`. */
export const CHOICE_LOOK =
  "rounded-patch border-seam bg-linen inline-flex min-h-11 items-center border px-4 py-2 aria-[current=page]:bg-berry aria-[current=page]:text-wool aria-[current=page]:font-bold";

/** Links, so that a choice works without scripts and can be shared. The link of the present choice is the current one. */
// [impl:game-catalog/fr-010#1]
export function CategoryFilter({ categories }: Pick<GameList, "categories">): ReactElement {
  const texts = useTexts(catalogTexts);
  const activeOptions = { exact: true, includeSearch: true };
  return (
    <nav aria-label={texts.filter}>
      <ul className="flex flex-wrap gap-3">
        <li>
          <Link to="/games" activeOptions={activeOptions} className={CHOICE_LOOK}>
            {texts.all}
          </Link>
        </li>
        {categories.map(({ id, name }) => (
          <li key={id}>
            <Link
              to="/games"
              search={{ category: id }}
              activeOptions={activeOptions}
              className={CHOICE_LOOK}
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
