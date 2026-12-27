import type { Quest } from "@knit-arcade/contracts";
import { type ReactElement, useEffect, useRef } from "react";

import { difficultyTexts, questReasonTexts, questTexts } from "../../texts/daily-quests.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { ProgressBar } from "../app-shell/progress-bar.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeQuest, describeQuestReward } from "./quest-text.ts";

interface QuestCardProps {
  readonly quest: Quest;
  /** It has just replaced another one, and the button that had the focus is gone. */
  readonly takesFocus: boolean;
  /** Undefined if this quest cannot be replaced. */
  readonly onReplace: (() => void) | undefined;
}

/** A quest with everything a player wants to know about it. */
export function QuestCard({ quest, takesFocus, onReplace }: QuestCardProps): ReactElement {
  const texts = useTexts(questTexts);
  const difficulties = useTexts(difficultyTexts);
  const reasons = useTexts(questReasonTexts);
  const language = useLanguage();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takesFocus) heading.current?.focus();
  }, [takesFocus]);
  const name = describeQuest(quest, language);
  return (
    <li className="rounded-patch bg-linen shadow-patch flex min-w-0 flex-col items-start gap-2 p-4">
      <p className="text-season font-bold">{difficulties[quest.difficulty]}</p>
      <h3 ref={heading} tabIndex={-1} className="text-lg font-bold wrap-anywhere">
        {name}
      </h3>
      <QuestProgress quest={quest} />
      <p>{texts.reward(...describeQuestReward(quest.reward, language))}</p>
      <p className="text-bark text-sm">{reasons[quest.reason]}</p>
      {onReplace !== undefined && (
        <ActionButton
          className="mt-auto"
          aria-label={texts.replaceQuest(name)}
          onClick={() => onReplace()}
        >
          {texts.replace}
        </ActionButton>
      )}
    </li>
  );
}

/** How far a quest is, as a bar and in words. */
export function QuestProgress({ quest }: { readonly quest: Quest }): ReactElement {
  const texts = useTexts(questTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { progress, target, state } = quest;
  const way = texts.progress(number(progress), number(target));
  return (
    <div className="flex w-full flex-col gap-1">
      <ProgressBar
        label={texts.progressOf(describeQuest(quest, language))}
        text={way}
        value={progress}
        max={target}
      />
      <p className="font-bold">{way}</p>
      {state === "completed" && <p className="font-bold">{texts.completed}</p>}
    </div>
  );
}
