import type { SessionProgress as Progress } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { sessionProgressTexts } from "../../texts/progression.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeLevelReward } from "./level-reward.ts";

/** What a settled session gave: its XP, and the levels that they led to. All of it is text, so nobody needs to see something move. */
// [impl:progression/fr-020#1]
export function SessionProgress({ progress }: { readonly progress: Progress }): ReactElement {
  const texts = useTexts(sessionProgressTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { xp, boosted, activeDayXp, levels } = progress;
  return (
    <div className="flex flex-col gap-2">
      <p>{boosted ? texts.boosted(number(xp)) : texts.xp(number(xp))}</p>
      {activeDayXp > 0 && <p>{texts.activeDay(number(activeDayXp))}</p>}
      {levels.length > 0 && (
        <ul className="flex flex-col gap-2">
          {levels.map(({ level, beads, booster, item }) => (
            <li key={level} className="stitched rounded-patch bg-linen p-4">
              <p className="font-bold">{texts.reached(number(level))}</p>
              <ul className="list-disc pl-6">
                {describeLevelReward(
                  { beads, booster, item: item && { ...item, name: nameIn(item.name, language) } },
                  language,
                ).map((part) => (
                  <li key={part}>{part}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link to="/progress" className="inline-flex min-h-11 items-center underline">
          {texts.toProgress}
        </Link>
      </p>
    </div>
  );
}

/** The settlement stores every language, because nobody knows in which one it will be read. English is always there. */
const nameIn = (names: Readonly<Record<string, string>>, language: string): string =>
  names[language] ?? names["en"] ?? "";
