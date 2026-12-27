import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadVisitor } from "../features/account/account-query.ts";
import { describePage } from "../features/app-shell/page-title.ts";
import { BoosterStatus } from "../features/boosters/booster-status.tsx";
import { loadRewards } from "../features/calendar/calendar-queries.ts";
import { CalendarSection } from "../features/calendar/calendar-section.tsx";
import { DEFAULT_PICTURE } from "../features/calendar/default-picture.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { rewardsTexts } from "../texts/rewards.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/rewards")({
  loader: async ({ context: { language } }) => {
    const visitor = await loadVisitor();
    // Nobody is asked for the calendar of a guest.
    if (visitor.status === "known" && visitor.account === null) return { rewards: null };
    return { rewards: await loadRewards(language) };
  },
  // The calendar belongs to one player.
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).rewards),
  component: Page,
});

const LINK = "inline-flex min-h-11 items-center underline";

/** Each section loads and fails alone. Quests and achievements add theirs after the calendar. */
function Page(): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(rewardsTexts);
  const { rewards } = Route.useLoaderData();
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{names.rewards}</h1>
      <p className="max-w-[70ch]">{texts.introduction}</p>
      {rewards === null ? (
        <GuestPart />
      ) : (
        <>
          <BoosterStatus initial={rewards.boosters} />
          <CalendarSection initial={rewards.calendar} />
          <p>
            <Link to="/progress" className={LINK}>
              {texts.progress}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}

function GuestPart(): ReactElement {
  const texts = useTexts(rewardsTexts);
  const { url, width, height } = DEFAULT_PICTURE;
  return (
    <>
      <img src={url} width={width} height={height} alt="" className="rounded-patch h-auto w-full" />
      <p className="max-w-[70ch]">{texts.guest}</p>
      <p className="flex flex-wrap gap-x-6">
        <Link to="/sign-in" search={{ to: "/rewards" }} className={LINK}>
          {texts.signIn}
        </Link>
        <Link to="/register" search={{ to: "/rewards" }} className={LINK}>
          {texts.register}
        </Link>
      </p>
    </>
  );
}
