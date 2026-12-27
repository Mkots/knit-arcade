import type { Quest, QuestReplacement, Quests } from "@knit-arcade/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useEffectEvent, useState } from "react";

import { questTexts } from "../../texts/daily-quests.ts";
import { useNotices } from "../app-shell/notices.tsx";
import { remainingSeconds } from "../app-shell/remaining-time.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { useRefreshOnReturn } from "../app-shell/use-refresh-on-return.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import { startCountdown } from "./countdown.ts";
import { questsQuery, refreshQuests } from "./queries.ts";
import { QuestCard } from "./quest-card.tsx";
import { describeQuest } from "./quest-text.ts";
import { ReplaceDialog } from "./replace-dialog.tsx";

const LINES = 14;
/** Whoever read the balances within this time before may have read them too early. */
const JUST_NOW_MS = 60_000;

interface QuestSectionProps {
  /** What the server read for the first view of the page. */
  readonly initial: Quests | undefined;
}

/** The three quests of today, and what the player can do with them. */
export function QuestSection({ initial }: QuestSectionProps): ReactElement {
  const texts = useTexts(questTexts);
  const language = useLanguage();
  const notices = useNotices();
  const query = useQuery({
    ...questsQuery(language),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  useRefreshOnReturn(refreshQuests);
  const { data, dataUpdatedAt, refetch } = query;
  useNewReward(data);
  const [question, setQuestion] = useState<Quest>();
  const [newQuestId, setNewQuestId] = useState<string>();

  const showResult = ({ quest }: QuestReplacement): void => {
    notices.show(texts.replaced(describeQuest(quest, language)));
    setNewQuestId(quest.id);
    setQuestion(undefined);
  };

  return (
    <>
      <LoadedSection
        title={texts.title}
        query={query}
        lines={LINES}
        hidesOutdated
        isEmpty={({ quests }) => quests.length === 0}
        empty={{ text: texts.empty }}
      >
        {({ quests, endsAt, serverTime, replacementAvailable }) => (
          <>
            <p className="max-w-[70ch]">{texts.rule}</p>
            <TimeLeft
              key={serverTime}
              endsAt={endsAt}
              serverTime={serverTime}
              arrivedAt={dataUpdatedAt}
              onEnd={() => void refetch()}
            />
            <ul className="grid gap-4 md:grid-cols-3">
              {quests.map((quest) => (
                <QuestCard
                  key={quest.id}
                  quest={quest}
                  takesFocus={quest.id === newQuestId}
                  onReplace={
                    replacementAvailable && quest.state === "open"
                      ? () => setQuestion(quest)
                      : undefined
                  }
                />
              ))}
            </ul>
            <p>{replacementAvailable ? texts.replacement : texts.noReplacement}</p>
          </>
        )}
      </LoadedSection>
      {question !== undefined && (
        <ReplaceDialog
          key={question.id}
          quest={question}
          // A dialog says a moment late that it was closed. The next one may be open by then.
          onClose={() => setQuestion((current) => (current === question ? undefined : current))}
          onReplaced={showResult}
        />
      )}
    </>
  );
}

/** Reading the quests can complete one, while the header reads the balances. */
function useNewReward(answer: Quests | undefined): void {
  const client = useQueryClient();
  const isNew = answer !== undefined && hasNewReward(answer);
  useEffect(() => {
    if (isNew) void refreshWallet(client);
  }, [isNew, client]);
}

const hasNewReward = ({ quests, serverTime }: Quests): boolean =>
  quests.some(
    ({ completedAt }) =>
      completedAt !== null && Date.parse(serverTime) - Date.parse(completedAt) < JUST_NOW_MS,
  );

interface TimeLeftProps extends Pick<Quests, "endsAt" | "serverTime"> {
  readonly arrivedAt: number;
  readonly onEnd: () => void;
}

/** The time until the quests end. The server and the first frame in the browser show the same. */
function TimeLeft({ endsAt, serverTime, arrivedAt, onEnd }: TimeLeftProps): ReactElement {
  const texts = useTexts(questTexts);
  const { duration } = formatsFor(useLanguage());
  const [seconds, setSeconds] = useState(() =>
    remainingSeconds({ endsAt, now: serverTime, elapsedMs: 0 }),
  );
  const end = useEffectEvent(onEnd);
  useEffect(
    () =>
      startCountdown({ endsAt, serverTime, arrivedAt, onChange: setSeconds, onEnd: () => end() }),
    [endsAt, serverTime, arrivedAt],
  );
  return <p className="tabular-nums">{texts.left(duration(seconds))}</p>;
}
