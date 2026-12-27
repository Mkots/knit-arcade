import { Button, BUTTON_LOOK } from "@knit-arcade/ui";
import { Link, useLocation } from "@tanstack/react-router";
import { type ReactElement, useId } from "react";

import { launchTexts } from "../../texts/games.ts";
import { useTexts } from "../language/texts.ts";
import { coveredStakes, DEMO } from "./make-choice.ts";
import { OpenSession } from "./open-session.tsx";
import { usePlayerState, useVisitorKind } from "./player-state.ts";
import { StakeChoice } from "./stake-choice.tsx";

const LINK = "inline-flex min-h-11 items-center underline";

interface LaunchPanelProps {
  readonly game: { readonly id: string; readonly title: string };
  /** On the page of a tournament. A stake then counts for it, and a demo never does. */
  readonly tournamentId?: string;
  /** The backend does not answer, so only a demo can be started. */
  readonly isOutdated?: boolean;
}

/** Where a visitor chooses between a demo and a stake. It decides nothing: the platform charges after the game has loaded. */
// [impl:game-catalog/fr-014#1]
export function LaunchPanel({
  game,
  tournamentId,
  isOutdated = false,
}: LaunchPanelProps): ReactElement {
  const texts = useTexts(launchTexts);
  const titleId = useId();
  const visitor = useVisitorKind();
  const { id, title } = game;
  return (
    <section
      aria-labelledby={titleId}
      className="stitched rounded-patch bg-linen shadow-patch flex flex-col items-start gap-4 p-6"
    >
      <h2 id={titleId} className="text-xl font-bold">
        {tournamentId === undefined ? texts.title : texts.titleOf(title)}
      </h2>
      <Link
        to="/play/$gameId"
        params={{ gameId: id }}
        state={{ launch: DEMO }}
        aria-label={texts.demoOf(title)}
        className={BUTTON_LOOK}
      >
        {texts.demo}
      </Link>
      <p className="text-bark text-sm">{texts.demoLacks}</p>
      {isOutdated && <p>{texts.outdated}</p>}
      {!isOutdated && visitor === "guest" && <Invitation />}
      {!isOutdated && visitor === "player" && (
        <PlayerPart gameId={id} tournamentId={tournamentId} />
      )}
      {!isOutdated && visitor === "unknown" && <p>{texts.unreadable}</p>}
      {visitor === "player" && (
        <Link to="/sessions" className={LINK}>
          {texts.sessions}
        </Link>
      )}
    </section>
  );
}

// [impl:game-catalog/fr-013#1]
function Invitation(): ReactElement {
  const texts = useTexts(launchTexts);
  // The language of the page stays the same after the way through the account.
  const to = useLocation({ select: ({ publicHref }) => publicHref });
  return (
    <>
      <p>{texts.accountAdds}</p>
      <div className="flex flex-wrap gap-x-6">
        <Link to="/sign-in" search={{ to }} className={LINK}>
          {texts.signIn}
        </Link>
        <Link to="/register" search={{ to }} className={LINK}>
          {texts.register}
        </Link>
      </div>
    </>
  );
}

interface PlayerPartProps {
  readonly gameId: string;
  readonly tournamentId: string | undefined;
}

function PlayerPart({ gameId, tournamentId }: PlayerPartProps): ReactElement {
  const texts = useTexts(launchTexts);
  const { data, isPending, isError, isFetching, refetch } = usePlayerState({ enabled: true });
  if (isPending) return <output>{texts.reading}</output>;
  // An older answer says nothing about what can be paid now.
  if (isError) {
    return (
      <>
        <p role="alert">{texts.unreadable}</p>
        <Button disabled={isFetching} onClick={() => void refetch()}>
          {texts.retry}
        </Button>
      </>
    );
  }
  const { beads, session } = data;
  if (session !== undefined) return <OpenSession session={session} gameId={gameId} />;
  if (coveredStakes(beads).length === 0) {
    return (
      <>
        <p>{texts.tooPoor}</p>
        <Link to="/wallet" className={LINK}>
          {texts.refill}
        </Link>
      </>
    );
  }
  return <StakeChoice gameId={gameId} beads={beads} tournamentId={tournamentId} />;
}
