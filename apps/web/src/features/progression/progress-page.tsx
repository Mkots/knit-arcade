import type { LevelOfPlayer, Progression } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { progressTexts, sourceHintTexts, sourceTexts } from "../../texts/progression.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { useReloadAt } from "../calendar/use-reload-at.ts";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeLevelReward } from "./level-reward.ts";
import { progressionQuery } from "./progression-queries.ts";

const LINES = 24;
/** Each group ends with a level that has an item. */
const GROUP = 5;

interface ProgressOfPlayerProps {
  /** What the server read for the first view of the page. */
  readonly initial: Progression | undefined;
}

/** Where the player stands in the season, what comes next, and why. */
// [impl:progression/fr-019#1]
export function ProgressOfPlayer({ initial }: ProgressOfPlayerProps): ReactElement {
  const texts = useTexts(progressTexts);
  const query = useQuery({
    ...progressionQuery(useLanguage()),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  useReloadAt(query, ({ season }) => [season.endsAt]);
  return (
    <LoadedSection title={texts.season} query={query} lines={LINES} hidesOutdated>
      {(progression) => (
        <div className="flex flex-col gap-8">
          <Standing progression={progression} />
          <Sources progression={progression} />
          <Levels levels={progression.levels} />
        </div>
      )}
    </LoadedSection>
  );
}

function Standing({ progression }: { readonly progression: Progression }): ReactElement {
  const texts = useTexts(progressTexts);
  const { number, season: nameSeason } = formatsFor(useLanguage());
  const { season, level, xp } = progression;
  return (
    <div className="stitched rounded-patch bg-season-soft shadow-patch flex flex-col gap-4 p-6">
      <p className="text-season text-2xl font-bold">{texts.level(number(level))}</p>
      <p>{texts.total(number(xp), nameSeason(season.id))}</p>
      <WayToNext progression={progression} />
      <p>
        {texts.ends} <Instant value={season.endsAt} isEnd />
      </p>
    </div>
  );
}

function WayToNext({
  progression: { level, xp, levelXp, nextLevelXp, levels },
}: {
  readonly progression: Progression;
}): ReactElement {
  const texts = useTexts(progressTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  if (nextLevelXp === null) return <p className="font-bold">{texts.top}</p>;
  const next = levels.find((each) => each.level === level + 1);
  const [gained, needed] = [xp - levelXp, nextLevelXp - levelXp];
  const name = number(level + 1);
  const way = texts.ofXp(number(gained), number(needed), name);
  return (
    <>
      <div className="flex flex-col gap-1">
        <progress
          aria-label={texts.wayTo(name)}
          aria-valuetext={way}
          value={gained}
          max={needed}
          className="border-seam bg-linen [&::-webkit-progress-bar]:bg-linen [&::-webkit-progress-value]:bg-season [&::-moz-progress-bar]:bg-season h-4 w-full appearance-none overflow-hidden rounded-mark border"
        />
        <p className="font-bold">{way}</p>
        <p>{texts.missing(number(nextLevelXp - xp))}</p>
      </div>
      {next !== undefined && (
        <p>
          {texts.next} {describeLevelReward(next, language).join(", ")}
        </p>
      )}
    </>
  );
}

function Sources({
  progression: { xp: total, sources },
}: {
  readonly progression: Progression;
}): ReactElement {
  const texts = useTexts(progressTexts);
  const names = useTexts(sourceTexts);
  const hints = useTexts(sourceHintTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-bold">{texts.sources}</h3>
      {total === 0 && <p>{texts.startHere}</p>}
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 sm:max-w-[70ch]">
        {sources.map(({ source, xp }) => (
          <div key={source} className="col-span-2 grid grid-cols-subgrid">
            <dt>
              <span className="font-bold">{names[source]}</span>
              <span className="text-bark block text-sm">{hints[source]}</span>
            </dt>
            <dd className="font-bold">{texts.amount(number(xp))}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Groups can be opened, so that 59 rewards are not in the way of what follows. The next reward is visible from the start. */
function Levels({ levels }: Pick<Progression, "levels">): ReactElement {
  const texts = useTexts(progressTexts);
  const { number } = formatsFor(useLanguage());
  const groups = Map.groupBy(levels, ({ level }) => Math.ceil(level / GROUP));
  const next = levels.find(({ state }) => state === "ahead")?.level;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-bold">{texts.levels}</h3>
      {[...groups].map(([group, members]) => {
        const range = texts.range(number(members[0]?.level ?? 0), number(group * GROUP));
        return (
          <details key={group} open={members.some(({ level }) => level === next)}>
            <summary className="min-h-11 cursor-pointer py-2.5 font-bold">{range}</summary>
            <ol aria-label={range} className="flex flex-col gap-2 pb-4">
              {members.map((level) => (
                <Level key={level.level} level={level} />
              ))}
            </ol>
          </details>
        );
      })}
    </div>
  );
}

function Level({ level: entry }: { readonly level: LevelOfPlayer }): ReactElement {
  const texts = useTexts(progressTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { level, xp, state, item } = entry;
  return (
    <li className="rounded-mark bg-linen shadow-patch flex items-center gap-4 p-4">
      <div className="min-w-0 flex-1">
        <p className="font-bold">{texts.level(number(level))}</p>
        <p className="wrap-anywhere">{describeLevelReward(entry, language).join(", ")}</p>
        <p className="text-bark text-sm">
          {state === "received" ? texts.received : `${texts.ahead}. ${texts.from(number(xp))}`}
        </p>
      </div>
      {item !== null && (
        <img
          src={item.image.url}
          width={item.image.width}
          height={item.image.height}
          alt={item.image.alt ?? ""}
          loading="lazy"
          className="bg-season-soft rounded-mark size-20 shrink-0 object-contain"
        />
      )}
    </li>
  );
}
