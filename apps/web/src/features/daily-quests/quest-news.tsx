import type { Quest } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { questNewsTexts } from "../../texts/daily-quests.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeQuest, describeQuestReward } from "./quest-text.ts";

/**
 * Names the quests that a session completed. It has to be on the page before there are any, because assistive technology only announces what
 * is added to a region that it knows. Each quest is added once.
 */
// [impl:daily-quests/fr-018#1]
export function QuestNews({ quests }: { readonly quests: readonly Quest[] }): ReactElement {
  const texts = useTexts(questNewsTexts);
  const language = useLanguage();
  return (
    <div aria-live="polite" className="flex flex-col gap-2">
      {quests.map((quest) => (
        <div key={quest.id} className="stitched rounded-patch bg-linen p-4">
          <p className="font-bold">{texts.completed(describeQuest(quest, language))}</p>
          <p>{texts.reward(...describeQuestReward(quest.reward, language))}</p>
        </div>
      ))}
    </div>
  );
}
