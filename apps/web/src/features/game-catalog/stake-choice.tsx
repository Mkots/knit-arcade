import type { Stake } from "@knit-arcade/contracts";
import { useNavigate } from "@tanstack/react-router";
import { type ReactElement, type SubmitEvent, useId, useRef, useState } from "react";

import { launchTexts } from "../../texts/games.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { coveredStakes, makeChoice, STAKES } from "./make-choice.ts";

interface StakeChoiceProps {
  readonly gameId: string;
  readonly beads: number;
  readonly tournamentId: string | undefined;
}

/** Hands the chosen stake over to the play page. Nothing is charged here. */
export function StakeChoice({ gameId, beads, tournamentId }: StakeChoiceProps): ReactElement {
  const texts = useTexts(launchTexts);
  const { plural } = formatsFor(useLanguage());
  const hintId = useId();
  const navigate = useNavigate();
  const isLeaving = useRef(false);
  const [chosen, setChosen] = useState<Stake>();
  const covered = coveredStakes(beads);
  const describeBeads = (count: number) => plural(count, { one: texts.bead, other: texts.beads });

  const start = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    if (chosen === undefined || isLeaving.current) return;
    isLeaving.current = true;
    const launch = makeChoice(chosen, tournamentId, () => crypto.randomUUID());
    await navigate({ to: "/play/$gameId", params: { gameId }, state: { launch } });
    isLeaving.current = false;
  };

  return (
    <form className="flex flex-col items-start gap-4" onSubmit={(event) => void start(event)}>
      <p>{texts.balance(describeBeads(beads))}</p>
      <fieldset className="flex flex-col gap-1">
        <legend className="font-bold">{texts.stake}</legend>
        {STAKES.map((stake) => {
          const isCovered = covered.includes(stake);
          return (
            <label key={stake} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="stake"
                required
                className="accent-berry size-6"
                checked={chosen === stake}
                disabled={!isCovered}
                aria-describedby={isCovered ? undefined : `${hintId}-${stake}`}
                onChange={() => setChosen(stake)}
              />
              <span>{describeBeads(stake)}</span>
              {!isCovered && (
                <span id={`${hintId}-${stake}`} className="text-bark text-sm">
                  {texts.tooExpensive}
                </span>
              )}
            </label>
          );
        })}
      </fieldset>
      <ActionButton type="submit">{texts.start}</ActionButton>
    </form>
  );
}
