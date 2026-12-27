import type { GameSession } from "@knit-arcade/contracts";
import { BUTTON_LOOK } from "@knit-arcade/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { launchTexts } from "../../texts/games.ts";
import { useTexts } from "../language/texts.ts";

interface OpenSessionProps {
  readonly session: Pick<GameSession, "game">;
  /** The game of the page. */
  readonly gameId: string;
}

/** The way back to the open paid session. The play page finds the session by itself, so it gets no choice. */
export function OpenSession({ session: { game }, gameId }: OpenSessionProps): ReactElement {
  const texts = useTexts(launchTexts);
  return (
    <>
      <p>{game.id === gameId ? texts.openHere : texts.openElsewhere(game.title)}</p>
      <Link to="/play/$gameId" params={{ gameId: game.id }} className={BUTTON_LOOK}>
        {texts.resume}
      </Link>
    </>
  );
}
