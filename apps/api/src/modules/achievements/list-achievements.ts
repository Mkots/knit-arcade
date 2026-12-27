import {
  type Achievement,
  ACHIEVEMENT_TIERS,
  type AchievementList,
  type AchievementTier,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { chooseText } from "../../localized-text.ts";
import { createPictures, type Locale } from "../../pictures.ts";
import { boundsOf } from "../seasons/index.ts";
import type { AchievementsOptions } from "./dependencies.ts";
import { periodOf, type ProgressOfPlayer, TIER_REWARDS } from "./rules.ts";
import {
  readAchievements,
  readProgress,
  readTiers,
  type StoredAchievement,
  type UnlockedTier,
} from "./store.ts";

const ENDED_WINDOW_SHOWN_MS = 30 * 24 * 60 * 60 * 1000;

type ListOptions = Pick<AchievementsOptions, "publishedGames" | "mediaUrl">;

interface ListQuestion {
  /** Nothing for a guest. */
  readonly accountId: string | undefined;
  readonly locale: Locale;
  readonly now: Date;
  /** Only achievements that are limited to this game. */
  readonly gameId?: string | undefined;
  /** Only entries with a tier that this session caused. */
  readonly gameSessionId?: string | undefined;
}

/** An achievement in one of its periods. */
interface Entry {
  readonly achievement: StoredAchievement;
  readonly periodKey: string;
  readonly isOpen: boolean;
  /** Of this player in this period. */
  readonly tiers: readonly UnlockedTier[];
}

/** What a player or a guest can earn now, and what this player earned before. */
// [impl:achievements/fr-014#1]
export async function listAchievements(
  tx: Transaction,
  { publishedGames, mediaUrl }: ListOptions,
  { accountId, locale, now, gameId, gameSessionId }: ListQuestion,
): Promise<AchievementList> {
  const stored = await readAchievements(tx);
  const offered = new Set((await publishedGames(tx)).map(({ id }) => id));
  const progress = accountId === undefined ? undefined : await readProgress(tx, accountId);
  const unlocked = accountId === undefined ? [] : await readTiers(tx, accountId);
  const tiersOf = Map.groupBy(unlocked, ({ achievementId }) => achievementId);

  const found = stored
    .filter((achievement) => gameId === undefined || achievement.gameId === gameId)
    .flatMap((achievement) => {
      const isOffered = achievement.gameId === null || offered.has(achievement.gameId);
      const tiers = tiersOf.get(achievement.id) ?? [];
      const open = findOpen(achievement, { isOffered, tiers, now });
      const entries =
        accountId === undefined
          ? []
          : findEnded(achievement, { isOffered, tiers, now, openKey: open?.periodKey });
      if (open !== undefined) entries.push(open);
      return entries;
    })
    .filter(
      ({ tiers }) =>
        gameSessionId === undefined || tiers.some((tier) => tier.gameSessionId === gameSessionId),
    );
  const showPicture = createPictures(mediaUrl, locale);
  return {
    achievements: sortEntries(found, locale).map((entry) => {
      const { id, title, description, picture, metric } = entry.achievement;
      return {
        id,
        state: entry.isOpen ? "open" : "ended",
        title: chooseText(title, locale),
        description: chooseText(description, locale),
        picture: picture && showPicture(picture),
        metric,
        gameId: entry.achievement.gameId,
        minimumPerformance: entry.achievement.minimumPerformance,
        period: describePeriod(entry),
        countsFrom: countsFrom(entry.achievement).toISOString(),
        value: progress === undefined ? null : readValue(entry, progress),
        tiers: describeTiers(entry),
      };
    }),
  };
}

interface Situation {
  readonly isOffered: boolean;
  /** Of all periods. */
  readonly tiers: readonly UnlockedTier[];
  readonly now: Date;
}

/** The period in which an achievement can be earned now or, for a window, from its start on. */
function findOpen(
  achievement: StoredAchievement,
  { isOffered, tiers, now }: Situation,
): Entry | undefined {
  const { period, withdrawnAt } = achievement;
  if (!isOffered || withdrawnAt !== null) return undefined;
  const isWaiting = period.kind === "window" && now < period.startsAt;
  const periodKey = isWaiting ? "window" : periodOf(achievement, now);
  if (periodKey === undefined) return undefined;
  return { achievement, periodKey, isOpen: true, tiers: inPeriod(tiers, periodKey) };
}

/** Everything with a tier stays for good. A window without one is shown for a while, and a season without one is not. */
// [impl:achievements/fr-015#1]
function findEnded(
  achievement: StoredAchievement,
  { isOffered, tiers, now, openKey }: Situation & { readonly openKey: string | undefined },
): Entry[] {
  const { period, withdrawnAt } = achievement;
  const keys = new Set(tiers.map(({ periodKey }) => periodKey));
  const isJustOver =
    period.kind === "window" &&
    now >= period.endsAt &&
    now.getTime() <= period.endsAt.getTime() + ENDED_WINDOW_SHOWN_MS;
  if (isJustOver && isOffered && withdrawnAt === null) keys.add("window");
  return [...keys]
    .filter((periodKey) => periodKey !== openKey)
    .map((periodKey) => ({
      achievement,
      periodKey,
      isOpen: false,
      tiers: inPeriod(tiers, periodKey),
    }));
}

const inPeriod = (tiers: readonly UnlockedTier[], key: string): UnlockedTier[] =>
  tiers.filter(({ periodKey }) => periodKey === key);

function sortEntries(entries: readonly Entry[], locale: Locale): Entry[] {
  const byText = new Intl.Collator(locale).compare;
  return entries.toSorted((one, other) => {
    if (one.isOpen !== other.isOpen) return one.isOpen ? -1 : 1;
    const byEnd = one.isOpen ? 0 : endOf(other) - endOf(one);
    return (
      byEnd ||
      one.achievement.sortOrder - other.achievement.sortOrder ||
      byText(chooseText(one.achievement.title, locale), chooseText(other.achievement.title, locale))
    );
  });
}

/** When an entry ended, or would have ended if its game were still offered. */
function endOf({ achievement: { period, withdrawnAt }, periodKey }: Entry): number {
  const withdrawn = withdrawnAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  if (period.kind === "permanent") return withdrawn;
  const { endsAt } = period.kind === "window" ? period : boundsOf(periodKey);
  return Math.min(withdrawn, endsAt.getTime());
}

function describePeriod({ achievement: { period }, periodKey }: Entry): Achievement["period"] {
  if (period.kind === "permanent") return { kind: "permanent" };
  if (period.kind === "season") {
    const endsAt = boundsOf(periodKey).endsAt.toISOString();
    return { kind: "season", seasonId: periodKey, endsAt };
  }
  const { startsAt, endsAt } = period;
  return { kind: "window", startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
}

const countsFrom = ({ period, countsFrom: accepted }: StoredAchievement): Date =>
  period.kind === "window" ? period.startsAt : accepted;

/** The values of an old period are removed after a while, and its tiers are not. */
function readValue({ achievement, periodKey, tiers }: Entry, progress: ProgressOfPlayer): number {
  const { id, thresholds } = achievement;
  return Math.max(progress.valueOf(id, periodKey), ...tiers.map(({ tier }) => thresholds[tier]));
}

function describeTiers({ achievement: { thresholds }, tiers }: Entry): Achievement["tiers"] {
  return ACHIEVEMENT_TIERS.map((tier) => ({
    tier,
    threshold: thresholds[tier],
    reward: TIER_REWARDS[tier],
    unlockedAt: tiers.find((each) => each.tier === tier)?.unlockedAt.toISOString() ?? null,
  }));
}

interface HighestTier {
  readonly title: StoredAchievement["title"];
  readonly tier: AchievementTier;
}

/** For the public profile, so without progress, dates and what is not unlocked. */
// [impl:achievements/fr-019#1]
export async function highestTiers(tx: Transaction, accountId: string): Promise<HighestTier[]> {
  const unlocked = Map.groupBy(
    await readTiers(tx, accountId),
    ({ achievementId }) => achievementId,
  );
  if (unlocked.size === 0) return [];
  const entries = (await readAchievements(tx)).flatMap((achievement) => {
    const tiers = unlocked.get(achievement.id) ?? [];
    return tiers.length === 0 ? [] : [{ achievement, periodKey: "", isOpen: true, tiers }];
  });
  return sortEntries(entries, "en").flatMap(({ achievement: { title }, tiers }) => {
    const tier = ACHIEVEMENT_TIERS.findLast((each) => tiers.some((one) => one.tier === each));
    return tier === undefined ? [] : [{ title, tier }];
  });
}
