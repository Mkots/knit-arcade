import type { Calendar, ReceivedDay } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";

import { calendarTexts, rewardsTexts } from "../../texts/rewards.ts";
import { useNotices } from "../app-shell/notices.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { BuyBackDialog, type MissedDay } from "./buy-back-dialog.tsx";
import { CalendarDayCard } from "./calendar-day.tsx";
import { calendarQuery } from "./calendar-queries.ts";
import { DEFAULT_PICTURE } from "./default-picture.ts";
import { describeReward } from "./reward-text.ts";
import { useReloadAt } from "./use-reload-at.ts";

const LINES = 24;

/** A dialog that is open. Each has its own number, so that one never takes over the dialog before it. */
interface Question {
  readonly missed: MissedDay;
  readonly number: number;
}

interface CalendarSectionProps {
  /** What the server read for the first view of the page. */
  readonly initial: Calendar | undefined;
}

/** The current month with what the player can do on each day. */
// [impl:daily-rewards/fr-010#1]
export function CalendarSection({ initial }: CalendarSectionProps): ReactElement {
  const texts = useTexts(calendarTexts);
  const language = useLanguage();
  const notices = useNotices();
  const query = useQuery({
    ...calendarQuery(language),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  useReloadAt(query, ({ dayEndsAt }) => [dayEndsAt]);
  const [question, setQuestion] = useState<Question>();
  const [receivedDay, setReceivedDay] = useState<string>();
  const { data } = query;

  const showResult = ({ day, reward: { stitches, booster } }: ReceivedDay): void => {
    const parts = describeReward({ stitches, booster: booster?.kind ?? null }, language);
    notices.show(
      parts.booster === undefined
        ? texts.received(parts.stitches)
        : texts.receivedWithBooster(parts.stitches, parts.booster),
    );
    setReceivedDay(day);
    setQuestion(undefined);
  };

  return (
    <>
      <LoadedSection
        title={data?.theme?.title ?? texts.theme}
        query={query}
        lines={LINES}
        hidesOutdated
      >
        {(calendar) => (
          <>
            <MonthHead calendar={calendar} />
            <ol className="grid grid-cols-2 gap-2 md:grid-cols-7">
              {calendar.days.map((entry) => (
                <CalendarDayCard
                  key={entry.day}
                  entry={entry}
                  isToday={entry.day === calendar.today}
                  takesFocus={entry.day === receivedDay}
                  onReceived={showResult}
                  onBuyBack={(missed) =>
                    setQuestion((last) => ({ missed, number: (last?.number ?? 0) + 1 }))
                  }
                />
              ))}
            </ol>
          </>
        )}
      </LoadedSection>
      {question !== undefined && (
        <BuyBackDialog
          key={question.number}
          missed={question.missed}
          stitches={data?.stitchBalance ?? 0}
          // A dialog says a moment late that it was closed. The next one, also about the same day, may be open by then.
          onClose={() => setQuestion((current) => (current === question ? undefined : current))}
          onReceived={showResult}
        />
      )}
    </>
  );
}

/** What counts for the whole month. A part that its definition does not have is the default one. */
// [impl:daily-rewards/fr-018#1]
function MonthHead({ calendar }: { readonly calendar: Calendar }): ReactElement {
  const texts = useTexts(calendarTexts);
  const rewards = useTexts(rewardsTexts);
  const language = useLanguage();
  const { month, theme, dayEndsAt, monthEndsAt, stitchBalance } = calendar;
  const { url, width, height } = theme?.picture ?? DEFAULT_PICTURE;
  return (
    <>
      <img
        src={url}
        width={width}
        height={height}
        alt=""
        className="rounded-patch bg-season-soft aspect-8/3 w-full object-cover"
      />
      <p className="text-lg font-bold">{texts.title(formatsFor(language).season(month))}</p>
      <p className="max-w-[70ch]">{theme?.description ?? texts.description}</p>
      <p>
        {texts.dayEnds} <Instant value={dayEndsAt} isEnd />
      </p>
      <p>
        {texts.monthEnds} <Instant value={monthEndsAt} isEnd />
      </p>
      <p className="font-bold">
        {texts.balance(describeAmount(stitchBalance, "stitches", language))}
      </p>
      <noscript>
        <p>{rewards.noScript}</p>
      </noscript>
    </>
  );
}
