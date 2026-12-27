import type { AchievementDocument } from "@knit-arcade/contracts";

const DAY_MS = 24 * 60 * 60 * 1000;
const OPENING_DAYS = 7;

interface Shipped {
  readonly id: string;
  readonly document: AchievementDocument;
}

type Description = Pick<AchievementDocument, "metric" | "period"> &
  Partial<Pick<AchievementDocument, "gameId" | "minimumPerformance">> & {
    readonly title: string;
    readonly description: string;
    /** Of bronze, silver and gold. */
    readonly thresholds: readonly [number, number, number];
  };

const PERMANENT = { kind: "permanent" } as const;
const SEASON = { kind: "season" } as const;

const describeSet = (openingWeek: AchievementDocument["period"]): readonly Description[] => [
  {
    title: "Warming Up",
    description: "Finish paid games. Every one counts, whatever its stake and its end.",
    metric: "settled_sessions",
    period: PERMANENT,
    thresholds: [10, 100, 500],
  },
  {
    title: "Steady Hands",
    description: "Reach a high performance in a paid game of your choice.",
    metric: "best_performance",
    period: PERMANENT,
    thresholds: [500, 750, 950],
  },
  {
    title: "Well Travelled",
    description: "Finish a paid session in different games of the arcade.",
    metric: "distinct_games",
    period: PERMANENT,
    thresholds: [1, 2, 3],
  },
  {
    title: "Champion",
    description: "Win tournaments.",
    metric: "tournaments_won",
    period: PERMANENT,
    thresholds: [1, 3, 10],
  },
  {
    title: "Deep Delver",
    description: "Finish paid sessions of Dungeon Run.",
    metric: "settled_sessions",
    gameId: "dungeon-run",
    period: PERMANENT,
    thresholds: [5, 50, 200],
  },
  {
    title: "All-Rounder",
    description: "Reach a performance of at least 600 in different games within one season.",
    metric: "distinct_games",
    minimumPerformance: 600,
    period: SEASON,
    thresholds: [1, 2, 3],
  },
  {
    title: "Regular",
    description: "Play a paid game on different days of a season.",
    metric: "active_days",
    period: SEASON,
    thresholds: [5, 12, 20],
  },
  {
    title: "Climber",
    description: "Climb through the levels of a season.",
    metric: "level_reached",
    period: SEASON,
    thresholds: [5, 15, 30],
  },
  {
    title: "Contender",
    description: "Get a place in the tournaments of a season.",
    metric: "tournaments_entered",
    period: SEASON,
    thresholds: [1, 3, 8],
  },
  {
    title: "Opening Week",
    description: "Reach a high performance in Meteor Rush in its first week.",
    metric: "best_performance",
    gameId: "meteor-rush",
    period: openingWeek,
    thresholds: [400, 650, 900],
  },
];

/**
 * The achievements that come with the platform. Their identifiers never change. The window of the opening week is only looked at when it is
 * accepted, so a later start of the platform does not move it.
 */
// [impl:achievements/fr-020#1]
export function createFirstSet(now: Date): readonly Shipped[] {
  const dayAfter = (days: number): string =>
    new Date(now.getTime() + days * DAY_MS).toISOString().slice(0, 10);
  const openingWeek = {
    kind: "window",
    startsOn: dayAfter(1),
    endsOn: dayAfter(1 + OPENING_DAYS),
  } as const;
  return describeSet(openingWeek).map(
    (
      {
        title,
        description,
        thresholds: [bronze, silver, gold],
        gameId = null,
        minimumPerformance = null,
        ...rest
      },
      index,
    ) => ({
      id: `00000000-0000-7000-8012-${String(index + 1).padStart(12, "0")}`,
      document: {
        ...rest,
        title: { en: title },
        description: { en: description },
        picture: null,
        sortOrder: (index + 1) * 10,
        gameId,
        minimumPerformance,
        thresholds: { bronze, silver, gold },
      },
    }),
  );
}
