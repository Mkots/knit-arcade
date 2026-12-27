import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadVisitor } from "../features/account/account-query.ts";
import { AchievementsSection } from "../features/achievements/achievement-list.tsx";
import { loadAchievements } from "../features/achievements/achievement-queries.ts";
import { describePage } from "../features/app-shell/page-title.ts";
import { BoosterStatus } from "../features/boosters/booster-status.tsx";
import { loadRewards } from "../features/calendar/calendar-queries.ts";
import { CalendarSection } from "../features/calendar/calendar-section.tsx";
import { DEFAULT_PICTURE } from "../features/calendar/default-picture.ts";
import { loadQuests } from "../features/daily-quests/queries.ts";
import { QuestSection } from "../features/daily-quests/quest-section.tsx";
import { getGames } from "../features/game-catalog/get-catalog.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { questTexts } from "../texts/daily-quests.ts";
import { rewardsTexts } from "../texts/rewards.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/rewards")({
  loader: async ({ context: { language } }) => {
    const visitor = await loadVisitor();
    const isGuest = visitor.status === "known" && visitor.account === null;
    const [rewards, quests, achievements, games] = await Promise.all([
      // Nobody is asked for the calendar and the quests of a guest.
      isGuest ? null : loadRewards(language),
      isGuest ? undefined : loadQuests(language),
      loadAchievements(language),
      getGames({ data: language }),
    ]);
    return { rewards, quests, achievements, titles: readTitles(games) };
  },
  // Calendar and quests belong to one player.
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).rewards),
  component: Page,
});

/** Without the catalog, achievements do not name their games. */
const readTitles = (answer: Awaited<ReturnType<typeof getGames>>): Record<string, string> =>
  "value" in answer
    ? Object.fromEntries(answer.value.games.map(({ id, title }) => [id, title]))
    : {};

const LINK = "inline-flex min-h-11 items-center underline";

/** Each section loads and fails alone. */
function Page(): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(rewardsTexts);
  const { rewards, quests, achievements, titles } = Route.useLoaderData();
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
          <QuestSection initial={quests} />
          <p>
            <Link to="/progress" className={LINK}>
              {texts.progress}
            </Link>
          </p>
        </>
      )}
      <AchievementsSection initial={achievements} games={titles} isGuest={rewards === null} />
    </div>
  );
}

function GuestPart(): ReactElement {
  const texts = useTexts(rewardsTexts);
  const quests = useTexts(questTexts);
  const { url, width, height } = DEFAULT_PICTURE;
  return (
    <>
      <img src={url} width={width} height={height} alt="" className="rounded-patch h-auto w-full" />
      <p className="max-w-[70ch]">{texts.guest}</p>
      <section aria-labelledby="quests" className="flex flex-col gap-4">
        <h2 id="quests" className="text-xl font-bold">
          {quests.title}
        </h2>
        <p className="max-w-[70ch]">{quests.guest}</p>
      </section>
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
