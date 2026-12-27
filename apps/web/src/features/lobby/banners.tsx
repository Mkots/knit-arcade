import type { Banner } from "@knit-arcade/contracts";
import { BUTTON_LOOK, Parallax } from "@knit-arcade/ui";
import { useHydrated } from "@tanstack/react-router";
import { type ReactElement, useId, useRef, useState } from "react";

import { lobbyTexts } from "../../texts/lobby.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { PlatformLink } from "./platform-link.tsx";

interface BannersProps {
  /** At least one. */
  readonly banners: readonly Banner[];
}

/** A list that scrolls sideways, so it also works with touch and without scripts. It never moves by itself. */
// [impl:lobby-content/fr-007#1]
export function Banners({ banners }: BannersProps): ReactElement {
  const list = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState(0);
  const count = banners.length;
  const show = (index: number): void => {
    const element = list.current;
    if (element !== null) element.scrollTo({ left: index * element.clientWidth });
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="parallax-area">
        <ul
          ref={list}
          onScroll={({ currentTarget: { scrollLeft, clientWidth } }) =>
            setShown(Math.round(scrollLeft / clientWidth))
          }
          className="rounded-patch shadow-patch flex snap-x snap-mandatory overflow-x-auto"
        >
          {banners.map((banner, index) => (
            <BannerSlide
              key={banner.id}
              banner={banner}
              isFirst={index === 0}
              place={count > 1 ? { index, count } : undefined}
            />
          ))}
        </ul>
      </div>
      {count > 1 && <Controls count={count} shown={shown} onShow={show} />}
    </div>
  );
}

interface Place {
  readonly index: number;
  readonly count: number;
}

function usePosition(): (place: Place) => string {
  const texts = useTexts(lobbyTexts);
  const { number } = formatsFor(useLanguage());
  return ({ index, count }) => texts.position(number(index + 1), number(count));
}

function BannerSlide({
  banner: { title, text, button, pictures, target },
  isFirst,
  place,
}: {
  readonly banner: Banner;
  readonly isFirst: boolean;
  readonly place: Place | undefined;
}): ReactElement {
  const titleId = useId();
  const describePosition = usePosition();
  return (
    <li className="bg-linen flex w-full shrink-0 snap-start flex-col">
      {place !== undefined && <span className="sr-only">{describePosition(place)}</span>}
      <BannerPicture pictures={pictures} isFirst={isFirst} />
      <div className="flex flex-col items-start gap-3 p-4 lg:p-6">
        <h2 id={titleId} className="text-2xl font-bold">
          {title}
        </h2>
        <p className="max-w-[70ch]">{text}</p>
        <PlatformLink path={target.path} aria-describedby={titleId} className={BUTTON_LOOK}>
          {button}
        </PlatformLink>
      </div>
    </li>
  );
}

/** Its frame has a fixed size and cuts off the layer inside, which is larger by the way that it moves. The text is outside of it. */
function BannerPicture({
  pictures: { phone, desktop },
  isFirst,
}: Pick<Banner, "pictures"> & { readonly isFirst: boolean }): ReactElement {
  return (
    <div className="bg-season-soft relative aspect-[4/3] overflow-clip lg:aspect-[3/1]">
      <div className="absolute inset-x-0 -inset-y-3 *:h-full">
        <Parallax>
          <picture>
            <source
              media="(min-width: 1024px)"
              srcSet={desktop.url}
              width={desktop.width}
              height={desktop.height}
            />
            <img
              src={phone.url}
              width={phone.width}
              height={phone.height}
              alt={phone.alt ?? ""}
              loading={isFirst ? "eager" : "lazy"}
              fetchPriority={isFirst ? "high" : "auto"}
              className="h-full w-full object-cover"
            />
          </picture>
        </Parallax>
      </div>
    </div>
  );
}

const CONTROL_LOOK =
  "rounded-patch border-seam bg-linen inline-flex min-h-11 min-w-11 items-center justify-center border px-2 aria-[current=true]:bg-berry aria-[current=true]:text-wool aria-[current=true]:font-bold aria-disabled:text-bark aria-disabled:cursor-not-allowed";

/** Without scripts they would do nothing. Their place is there from the start, so nothing moves when they appear. */
function Controls({
  count,
  shown,
  onShow,
}: {
  readonly count: number;
  readonly shown: number;
  readonly onShow: (index: number) => void;
}): ReactElement {
  const isStarted = useHydrated();
  const texts = useTexts(lobbyTexts);
  const { number } = formatsFor(useLanguage());
  const describePosition = usePosition();
  if (!isStarted) return <div className="min-h-11" />;
  const last = count - 1;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-label={texts.previous}
        aria-disabled={shown === 0}
        onClick={() => onShow(Math.max(0, shown - 1))}
        className={CONTROL_LOOK}
      >
        <Arrow direction="back" />
      </button>
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          aria-label={texts.goTo(number(index + 1))}
          aria-current={index === shown}
          onClick={() => onShow(index)}
          className={CONTROL_LOOK}
        >
          {number(index + 1)}
        </button>
      ))}
      <button
        type="button"
        aria-label={texts.next}
        aria-disabled={shown === last}
        onClick={() => onShow(Math.min(last, shown + 1))}
        className={CONTROL_LOOK}
      >
        <Arrow direction="on" />
      </button>
      {/* Says where the visitor is after each move. */}
      <p aria-live="polite" className="text-bark px-2">
        {describePosition({ index: shown, count })}
      </p>
    </div>
  );
}

function Arrow({ direction }: { readonly direction: "back" | "on" }): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-6 fill-none stroke-current stroke-2"
    >
      <path d={direction === "back" ? "M15 5 8 12l7 7" : "m9 5 7 7-7 7"} />
    </svg>
  );
}
