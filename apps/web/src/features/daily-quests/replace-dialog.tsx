import type { Quest, QuestReplacement } from "@knit-arcade/contracts";
import { Dialog } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { questTexts, replaceTexts } from "../../texts/daily-quests.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeQuest } from "./quest-text.ts";
import { describeRefusal, isUndecided, useReplaceQuest } from "./replace-quest.ts";

interface ReplaceDialogProps {
  /** As the player saw it when the dialog was opened. */
  readonly quest: Quest;
  readonly onClose: () => void;
  readonly onReplaced: (replacement: QuestReplacement) => void;
}

/** The question before a quest is replaced. It names what is lost. */
export function ReplaceDialog({ quest, onClose, onReplaced }: ReplaceDialogProps): ReactElement {
  const texts = useTexts(replaceTexts);
  const { progress: describeProgress } = useTexts(questTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const { mutate, error, isPending } = useReplaceQuest({ questId: quest.id, onReplaced });
  const { progress, target } = quest;
  return (
    <Dialog open title={texts.title} closeLabel={texts.cancel} onClose={onClose}>
      <p className="font-bold">{describeQuest(quest, language)}</p>
      <p>
        {progress === 0
          ? texts.nothingLost
          : texts.lost(describeProgress(number(progress), number(target)))}
      </p>
      <p>{texts.rule}</p>
      <output className="font-bold">
        {isPending && texts.running}
        {!isPending && error !== null && describeRefusal(error, language)}
      </output>
      {(error === null || isUndecided(error)) && (
        <ActionButton
          {...(isPending && { "aria-disabled": true })}
          onClick={() => {
            if (!isPending) mutate();
          }}
        >
          {texts.confirm}
        </ActionButton>
      )}
    </Dialog>
  );
}
