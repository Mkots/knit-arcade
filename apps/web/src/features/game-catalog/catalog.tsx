import type { GameList } from "@knit-arcade/contracts";
import { SectionState } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { catalogTexts } from "../../texts/games.ts";
import { destinationTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { CategoryFilter } from "./category-filter.tsx";
import { GameCard } from "./game-card.tsx";

interface CatalogProps {
  readonly list: GameList;
  /** From the address, so there may be no such category. */
  readonly chosenCategory: string | undefined;
  /** The list is a copy, because the backend does not answer. */
  readonly isOutdated: boolean;
}

export function Catalog({
  list: { games, categories },
  chosenCategory,
  isOutdated,
}: CatalogProps): ReactElement {
  const texts = useTexts(catalogTexts);
  const names = new Map(categories.map(({ id, name }) => [id, name]));
  const isLimited = chosenCategory !== undefined && names.has(chosenCategory);
  const shown = isLimited ? games.filter(({ categoryId }) => categoryId === chosenCategory) : games;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{useTexts(destinationTexts).games}</h1>
      {isOutdated && <p className="rounded-mark border-seam border p-4">{texts.outdated}</p>}
      {games.length === 0 ? (
        <SectionState mood="sleeping" text={texts.empty} />
      ) : (
        <>
          <CategoryFilter categories={categories} />
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((game) => (
              <GameCard key={game.id} game={game} category={names.get(game.categoryId)} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
