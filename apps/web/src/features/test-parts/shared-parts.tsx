import { Button, Mascot, Parallax, YarnLine } from "@knit-arcade/ui";
import { Link } from "@tanstack/react-router";
import { type ReactElement, type ReactNode, useId } from "react";

import { headTexts } from "../../texts/heads.ts";
import { testPartsTexts } from "../../texts/test-parts.ts";
import { useNotices } from "../app-shell/notices.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { useEffectivePreferences } from "../preferences/preferences.ts";
import { TestActions } from "./test-actions.tsx";
import { TestSections } from "./test-sections.tsx";

const MOODS = ["happy", "sad", "thinking", "sleeping", "cheering"] as const;
const SEASONS = ["classic", "spring", "summer", "autumn", "winter"] as const;
const WAITING_NOTICES = ["1", "2", "3", "4", "5"];

export function SharedParts(): ReactElement {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{useTexts(headTexts).testParts}</h1>
      <Address />
      <TestSections />
      <YarnLine />
      <TestActions />
      <Notices />
      <Times />
      <Pictures />
      <Decorations />
      <Preferences />
    </div>
  );
}

function Part({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section className="flex flex-col items-start gap-4">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** A field that has to survive a change of the window, and a filter in the address. */
function Address(): ReactElement {
  const texts = useTexts(testPartsTexts);
  const id = useId();
  const link = "inline-flex min-h-11 items-center underline aria-[current=page]:font-bold";
  return (
    <div className="flex flex-wrap items-center gap-4">
      <label htmlFor={id}>{texts.field}</label>
      <input
        id={id}
        type="text"
        className="border-seam rounded-mark bg-wool min-h-11 min-w-0 border px-3"
      />
      <Link to="/test/parts" className={link} activeOptions={{ exact: true }}>
        {texts.filterAll}
      </Link>
      <Link to="/test/parts" search={{ scarfs: "red" }} className={link}>
        {texts.filterRed}
      </Link>
    </div>
  );
}

function Notices(): ReactElement {
  const texts = useTexts(testPartsTexts);
  const { show } = useNotices();
  const showAll = (positions: readonly string[]): void => {
    for (const position of positions) show(texts.notice(position));
  };
  return (
    <Part title={texts.notices}>
      <Button onClick={() => showAll(["1"])}>{texts.noticeOne}</Button>
      <Button onClick={() => showAll(WAITING_NOTICES)}>{texts.noticeFive}</Button>
    </Part>
  );
}

function Times(): ReactElement {
  const texts = useTexts(testPartsTexts);
  const { plural, duration, season } = formatsFor(useLanguage());
  return (
    <Part title={texts.times}>
      <p>{texts.beads(plural(1_234_567, { one: "bead", other: "beads" }))}</p>
      <p>{texts.beads(plural(1, { one: "bead", other: "beads" }))}</p>
      <p>{texts.timeLeft(duration(7260))}</p>
      <p>{texts.seasonName(season("2027-01"))}</p>
      <p>
        <Instant value="2027-02-01T00:00:00.000Z" isEnd />
      </p>
      <p>
        <Instant value="2027-01-15T12:00:00.000Z" />
      </p>
    </Part>
  );
}

function Pictures(): ReactElement {
  const texts = useTexts(testPartsTexts);
  return (
    <>
      <Part title={texts.moods}>
        <div className="flex flex-wrap gap-4">
          {MOODS.map((mood) => (
            <Mascot key={mood} mood={mood} />
          ))}
        </div>
      </Part>
      <Part title={texts.seasons}>
        {SEASONS.map((season) => (
          <p
            key={season}
            data-season={season}
            className="bg-season-soft rounded-patch text-season p-4"
          >
            {texts.season}
          </p>
        ))}
      </Part>
    </>
  );
}

function Decorations(): ReactElement {
  const texts = useTexts(testPartsTexts);
  return (
    <Part title={texts.decorations}>
      <div className="stitched lift bg-linen rounded-patch shadow-patch p-4 lg:p-6">
        <Button>{texts.card}</Button>
      </div>
      <div className="bg-linen rounded-patch w-full overflow-clip p-8">
        <Parallax>
          <div className="bg-berry size-16 rounded-full" />
        </Parallax>
      </div>
    </Part>
  );
}

/** What a game would get. */
function Preferences(): ReactElement {
  const texts = useTexts(testPartsTexts);
  const { locale, theme, sound, reducedMotion } = useEffectivePreferences();
  return (
    <Part title={texts.preferences}>
      <data value={JSON.stringify({ locale, theme, sound, reducedMotion })} />
    </Part>
  );
}
