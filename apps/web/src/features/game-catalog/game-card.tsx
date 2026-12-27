import type { GameList } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

interface GameCardProps {
  readonly game: GameList["games"][number];
  readonly category: string | undefined;
  /** One level below the heading over the cards. */
  readonly heading?: "h2" | "h3" | undefined;
}

/** Games in the order of the catalog. */
export function GameCards({
  games,
  categories,
  heading,
}: GameList & Pick<GameCardProps, "heading">): ReactElement {
  const names = new Map(categories.map(({ id, name }) => [id, name]));
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {games.map((game) => (
        <GameCard
          key={game.id}
          game={game}
          category={names.get(game.categoryId)}
          heading={heading}
        />
      ))}
    </ul>
  );
}

function GameCard({ game, category, heading: Heading = "h2" }: GameCardProps): ReactElement {
  const { id, title, shortDescription, cover } = game;
  const { url, width, height, alt } = cover.landscape;
  return (
    <li className="group rounded-patch bg-linen shadow-patch relative flex flex-col overflow-hidden">
      <div className="bg-season-soft relative aspect-video overflow-hidden">
        <img
          src={url}
          width={width}
          height={height}
          alt={alt ?? ""}
          loading="lazy"
          className="cover-drift"
        />
      </div>
      <div className="flex flex-col gap-2 p-4">
        <Heading className="text-xl font-bold">
          {/* The whole card belongs to this link. */}
          <Link
            to="/games/$gameId"
            params={{ gameId: id }}
            className="inline-flex min-h-11 items-center underline after:absolute after:inset-0"
          >
            {title}
          </Link>
        </Heading>
        <p>{shortDescription}</p>
        {category !== undefined && <p className="text-bark text-sm">{category}</p>}
      </div>
    </li>
  );
}
