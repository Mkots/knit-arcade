import { calendarSchema, questsSchema, walletSchema } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { questTexts } from "../../texts/daily-quests.ts";
import { dailyTexts } from "../../texts/lobby.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { QuestProgress } from "../daily-quests/quest-card.tsx";
import { describeQuest } from "../daily-quests/quest-text.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import type { DailyParts } from "../public-content/load-lobby.server.ts";
import { RefillReason } from "../wallet/refill.tsx";
import { usePart } from "./use-part.ts";

const LINK = "inline-flex min-h-11 items-center underline";

interface DailyBlockProps {
  readonly parts: DailyParts;
  readonly loadedAt: number;
}

/** What a player can do today, and where. It only tells, and claims nothing. Each part fails alone. */
// [impl:lobby-content/fr-010#1]
export function DailyBlock({ parts, loadedAt }: DailyBlockProps): ReactElement {
  const texts = useTexts(dailyTexts);
  const language = useLanguage();
  return (
    <section aria-label={texts.today} className="flex flex-col gap-8">
      <TodaysQuests part={parts.quests} loadedAt={loadedAt} language={language} />
      <div className="grid gap-8 md:grid-cols-2">
        <TodaysReward part={parts.calendar} loadedAt={loadedAt} language={language} />
        <TodaysRefill part={parts.wallet} loadedAt={loadedAt} />
      </div>
    </section>
  );
}

interface PartProps<Name extends keyof DailyParts> {
  readonly part: DailyParts[Name];
  readonly loadedAt: number;
  readonly language: Language;
}

function TodaysQuests({ part, loadedAt, language }: PartProps<"quests">): ReactElement {
  const texts = useTexts(dailyTexts);
  const { title, empty } = useTexts(questTexts);
  const query = usePart({
    key: ["quests", loadedAt],
    part,
    load: (signal) => askPlatform(`/quests?locale=${language}`, { schema: questsSchema, signal }),
  });
  return (
    <LoadedSection
      title={title}
      query={query}
      lines={6}
      isEmpty={({ quests }) => quests.length === 0}
      empty={{ text: empty }}
    >
      {({ quests }) => (
        <>
          <ul className="grid gap-4 md:grid-cols-3">
            {quests.map((quest) => (
              <li
                key={quest.id}
                className="rounded-patch bg-linen shadow-patch flex min-w-0 flex-col gap-2 p-4"
              >
                <h3 className="font-bold wrap-anywhere">{describeQuest(quest, language)}</h3>
                <QuestProgress quest={quest} />
              </li>
            ))}
          </ul>
          <p>
            <Link to="/rewards" className={LINK}>
              {texts.toQuests}
            </Link>
          </p>
        </>
      )}
    </LoadedSection>
  );
}

function TodaysReward({ part, loadedAt, language }: PartProps<"calendar">): ReactElement {
  const texts = useTexts(dailyTexts);
  const query = usePart({
    key: ["calendar", loadedAt],
    part,
    load: (signal) =>
      askPlatform(`/calendar?locale=${language}`, { schema: calendarSchema, signal }),
  });
  return (
    <LoadedSection title={texts.calendar} query={query} lines={3}>
      {({ days, today }) => {
        const isWaiting = days.some(({ day, state }) => day === today && state === "available");
        return (
          <div>
            <p>{isWaiting ? texts.rewardWaits : texts.rewardReceived}</p>
            <Link to="/rewards" className={LINK}>
              {isWaiting ? texts.claim : texts.toCalendar}
            </Link>
          </div>
        );
      }}
    </LoadedSection>
  );
}

function TodaysRefill({ part, loadedAt }: Omit<PartProps<"wallet">, "language">): ReactElement {
  const texts = useTexts(dailyTexts);
  const query = usePart({
    key: ["wallet", loadedAt],
    part,
    load: (signal) => askPlatform("/wallet", { schema: walletSchema, signal }),
  });
  return (
    <LoadedSection title={texts.refill} query={query} lines={3}>
      {({ refill }) => (
        <div>
          <p>
            <RefillReason refill={refill} />
          </p>
          <Link to="/wallet" className={LINK}>
            {refill.state === "available" ? texts.takeRefill : texts.toWallet}
          </Link>
        </div>
      )}
    </LoadedSection>
  );
}
