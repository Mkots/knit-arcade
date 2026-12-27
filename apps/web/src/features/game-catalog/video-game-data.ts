import type { GameDetails } from "@knit-arcade/contracts";

import type { StructuredData } from "../search-engines/describe-page.ts";

/**
 * What a program reads about a game, in the words of https://schema.org/VideoGame. Everything here is on the page as well, so there is
 * no rating, which nobody can give, and no price.
 */
// [impl:game-catalog/fr-017#1]
export const describeVideoGame = ({
  cover,
  screenshots,
  category,
}: GameDetails): StructuredData => ({
  type: "VideoGame",
  details: {
    image: [cover.landscape, ...screenshots].map(({ url }) => url),
    genre: category.name,
    gamePlatform: "Web browser",
    playMode: "SinglePlayer",
  },
});
