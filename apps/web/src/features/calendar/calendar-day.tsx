import type { CalendarDay, ReceivedDay } from "@knit-arcade/contracts";
import { type ReactElement, useEffect, useRef } from "react";

import { calendarTexts, dayStateTexts, missedTexts } from "../../texts/rewards.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useNotices } from "../app-shell/notices.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import type { MissedDay } from "./buy-back-dialog.tsx";
import { DEFAULT_PICTURE } from "./default-picture.ts";
import { describeRefusal, useReceiveDay } from "./receive-day.ts";
import { describeReward } from "./reward-text.ts";

/** The card of a day is narrow where seven of them stand side by side. */
const NARROW = "w-full px-2!";

interface CalendarDayCardProps {
  readonly entry: CalendarDay;
  readonly isToday: boolean;
  /** It has just been received, and the button that had the focus is gone. */
  readonly takesFocus: boolean;
  readonly onReceived: (received: ReceivedDay) => void;
  readonly onBuyBack: (missed: MissedDay) => void;
}

export function CalendarDayCard({
  entry,
  isToday,
  takesFocus,
  onReceived,
  onBuyBack,
}: CalendarDayCardProps): ReactElement {
  const texts = useTexts(calendarTexts);
  const language = useLanguage();
  const { day, state, price, reward, text, picture } = entry;
  const name = formatsFor(language).day(day);
  const { stitches, booster } = describeReward(reward, language);
  return (
    <li
      {...(isToday && { "aria-current": "date" })}
      className="rounded-mark bg-linen shadow-patch aria-[current=date]:outline-berry flex min-w-0 flex-col overflow-hidden aria-[current=date]:outline-3"
    >
      <DayPicture day={day} picture={picture} />
      <div className="flex flex-1 flex-col items-start gap-1 p-2 text-sm">
        <h3 className="text-base font-bold">
          <time dateTime={day}>{name}</time>
        </h3>
        <p className="text-bark">{text ?? texts.dayText}</p>
        <p className="font-bold">{stitches}</p>
        {booster !== undefined && <p className="font-bold">{booster}</p>}
        <DayStatus state={state} price={price} takesFocus={takesFocus} />
        <div className="mt-auto w-full pt-1">
          {state === "available" && <ClaimButton day={day} name={name} onReceived={onReceived} />}
          {price !== null && (
            <ActionButton
              className={NARROW}
              aria-label={texts.buyBackDay(name, describeAmount(price, "stitches", language))}
              onClick={() => onBuyBack({ day, price, reward })}
            >
              {texts.buyBack}
            </ActionButton>
          )}
        </div>
      </div>
    </li>
  );
}

/** Decoration. Without a picture of its own, each day of a week shows its pocket of the default one. */
function DayPicture({ day, picture }: Pick<CalendarDay, "day" | "picture">): ReactElement {
  if (picture === null) {
    const column = (Number(day.slice(8)) - 1) % 7;
    return (
      <div
        className="bg-season-soft aspect-square bg-no-repeat"
        style={{
          backgroundImage: `url("${DEFAULT_PICTURE.url}")`,
          backgroundSize: "700% auto",
          backgroundPosition: `${(column / 6) * 100}% 39%`,
        }}
      />
    );
  }
  const { url, width, height } = picture;
  return (
    <img
      src={url}
      width={width}
      height={height}
      alt=""
      loading="lazy"
      className="bg-season-soft aspect-square w-full object-cover"
    />
  );
}

function DayStatus({
  state,
  price,
  takesFocus,
}: Pick<CalendarDay, "state" | "price"> & { readonly takesFocus: boolean }): ReactElement {
  const states = useTexts(dayStateTexts);
  const texts = useTexts(missedTexts);
  const language = useLanguage();
  const element = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (takesFocus) element.current?.focus();
  }, [takesFocus]);
  return (
    <p ref={element} tabIndex={-1}>
      {state === "missed"
        ? texts.missed(describeAmount(price ?? 0, "stitches", language))
        : states[state]}
    </p>
  );
}

interface ClaimButtonProps {
  readonly day: string;
  readonly name: string;
  readonly onReceived: (received: ReceivedDay) => void;
}

function ClaimButton({ day, name, onReceived }: ClaimButtonProps): ReactElement {
  const texts = useTexts(calendarTexts);
  const language = useLanguage();
  const notices = useNotices();
  const { mutate, isPending } = useReceiveDay({
    day,
    way: "claimed",
    onReceived,
    onRefused: (error) =>
      notices.show(texts.failed(name, describeRefusal(error, "claimed", language))),
  });
  return (
    <ActionButton
      className={NARROW}
      aria-label={texts.claimDay(name)}
      {...(isPending && { "aria-disabled": true })}
      onClick={() => {
        if (!isPending) mutate();
      }}
    >
      {texts.claim}
    </ActionButton>
  );
}
