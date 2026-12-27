import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { lobbyTexts } from "../../texts/lobby.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import type { Tournament } from "./tournaments.ts";

interface ActiveTournamentsProps {
  readonly tournaments: readonly Tournament[];
  /** When the list was read. */
  readonly loadedAt: number;
}

/** The tournaments that are running, and those that come next. */
// [impl:lobby-content/fr-009#1]
export function ActiveTournaments({ tournaments, loadedAt }: ActiveTournamentsProps): ReactElement {
  const texts = useTexts(lobbyTexts);
  const language = useLanguage();
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {tournaments.map(({ id, name, games, startsAt, endsAt, entryBeads }) => (
        <li
          key={id}
          className="rounded-patch bg-linen shadow-patch relative flex flex-col gap-1 p-4"
        >
          <h3 className="text-lg font-bold">
            <Link
              to="/tournaments/$tournamentId"
              params={{ tournamentId: id }}
              className="inline-flex min-h-11 items-center underline after:absolute after:inset-0"
            >
              {name}
            </Link>
          </h3>
          <p>{games.map(({ title }) => title).join(", ")}</p>
          <p>{texts.entry(describeAmount(entryBeads, "beads", language))}</p>
          <p className="text-bark text-sm">
            {Date.parse(startsAt) > loadedAt ? (
              <>
                {texts.starts} <Instant value={startsAt} />
              </>
            ) : (
              <>
                {texts.ends} <Instant value={endsAt} isEnd />
              </>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
