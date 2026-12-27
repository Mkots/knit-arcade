import type { Tournament } from "@knit-arcade/contracts";
import { Link, useLocation } from "@tanstack/react-router";
import { type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { ownEntryTexts } from "../../texts/tournaments.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useVisitorKind } from "../game-catalog/player-state.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { describeMissing, EntryDialog, type EntryIntent } from "./entry-dialog.tsx";
import { Fact, FACTS } from "./facts.tsx";

const LINK = "inline-flex min-h-11 items-center underline";

interface OwnEntryProps {
  readonly tournament: Tournament;
}

/** Where the player stands, or the way to take part. */
export function OwnEntry({ tournament }: OwnEntryProps): ReactElement {
  const texts = useTexts(ownEntryTexts);
  const [intent, setIntent] = useState<EntryIntent>();
  const [isNew, setIsNew] = useState(false);
  const titleId = useId();
  const part = useRef<HTMLElement>(null);
  // The button that had the focus is gone.
  useEffect(() => {
    if (isNew) part.current?.focus();
  }, [isNew]);
  return (
    <section
      ref={part}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="stitched rounded-patch bg-linen shadow-patch flex flex-col items-start gap-4 p-6"
    >
      <h2 id={titleId} className="text-xl font-bold">
        {texts.title}
      </h2>
      {tournament.mine === null ? (
        <WayIn
          tournament={tournament}
          onEnter={() => setIntent({ tournament, operationId: crypto.randomUUID() })}
        />
      ) : (
        <Entered tournament={tournament} mine={tournament.mine} />
      )}
      {intent !== undefined && (
        <EntryDialog
          key={intent.operationId}
          intent={intent}
          // A dialog says a moment late that it was closed, and the next one may be open by then.
          onClose={() => setIntent((current) => (current === intent ? undefined : current))}
          onEntered={() => {
            setIsNew(true);
            setIntent(undefined);
          }}
        />
      )}
    </section>
  );
}

function WayIn({
  tournament: { state, eligibility, entryBeads },
  onEnter,
}: OwnEntryProps & { readonly onEnter: () => void }): ReactElement {
  const texts = useTexts(ownEntryTexts);
  const language = useLanguage();
  const visitor = useVisitorKind();
  if (state === "scheduled") {
    return (
      <>
        <p>{texts.later}</p>
        {visitor === "guest" && <Invitation />}
      </>
    );
  }
  if (state !== "running") return <p>{texts.over}</p>;
  if (visitor === "unknown") return <p>{texts.unknown}</p>;
  if (eligibility === null) return <Invitation />;
  if (!eligibility.allowed) return <Obstacle eligibility={eligibility} />;
  return (
    <>
      <ActionButton onClick={onEnter}>
        {texts.enter(describeAmount(entryBeads, "beads", language))}
      </ActionButton>
      <noscript>
        <p>{texts.noScript}</p>
      </noscript>
    </>
  );
}

function Invitation(): ReactElement {
  const texts = useTexts(ownEntryTexts);
  // The language of the page stays the same after the way through the account.
  const to = useLocation({ select: ({ publicHref }) => publicHref });
  return (
    <>
      <p>{texts.guest}</p>
      <Link to="/sign-in" search={{ to }} className={LINK}>
        {texts.signIn}
      </Link>
    </>
  );
}

/** Why the player cannot enter now, and the next step. */
function Obstacle({
  eligibility: { reason, missingSessions },
}: {
  readonly eligibility: NonNullable<Tournament["eligibility"]>;
}): ReactElement {
  const texts = useTexts(ownEntryTexts);
  const language = useLanguage();
  if (reason === "not_enough_sessions") return <p>{describeMissing(missingSessions, language)}</p>;
  if (reason === "part_closed") return <p>{texts.part_closed}</p>;
  if (reason === "insufficient_balance") {
    return (
      <>
        <p>{texts.insufficient_balance}</p>
        <Link to="/wallet" className={LINK}>
          {texts.refill}
        </Link>
      </>
    );
  }
  return <p>{texts.over}</p>;
}

function Entered({
  tournament: { state },
  mine,
}: OwnEntryProps & { readonly mine: NonNullable<Tournament["mine"]> }): ReactElement {
  const texts = useTexts(ownEntryTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { paidBeads, returned, attempts, score, place, prizeBeads } = mine;
  const withoutPlace = state === "finalized" ? texts.noFinalPlace : texts.noPlace;
  const facts: readonly { readonly name: string; readonly value: ReactNode }[] = [
    { name: texts.paid, value: describeAmount(paidBeads, "beads", language) },
    { name: texts.attempts, value: number(attempts) },
    { name: texts.score, value: number(score) },
    ...(returned
      ? []
      : [{ name: texts.place, value: place === null ? withoutPlace : number(place) }]),
    ...(prizeBeads === null
      ? []
      : [{ name: texts.prize, value: describeAmount(prizeBeads, "beads", language) }]),
  ];
  return (
    <>
      {state === "running" && <p>{texts.entered}</p>}
      <dl className={FACTS}>
        {facts.map(({ name, value }) => (
          <Fact key={name} name={name}>
            {value}
          </Fact>
        ))}
      </dl>
      {returned && <p>{texts.returned}</p>}
    </>
  );
}
