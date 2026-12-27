import type { GameList } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

interface GameCardProps {
  readonly game: GameList["games"][number];
  readonly category: string | undefined;
}

export function GameCard({ game, category }: GameCardProps): ReactElement {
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
        <h2 className="text-xl font-bold">
          {/* The whole card belongs to this link. */}
          <Link
            to="/games/$gameId"
            params={{ gameId: id }}
            className="inline-flex min-h-11 items-center underline after:absolute after:inset-0"
          >
            {title}
          </Link>
        </h2>
        <p>{shortDescription}</p>
        {category !== undefined && <p className="text-bark text-sm">{category}</p>}
      </div>
    </li>
  );
}
