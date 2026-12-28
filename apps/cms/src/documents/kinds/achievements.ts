import {
  ACHIEVEMENT_TIERS,
  achievementMetricSchema,
  type JsonValue,
  achievementDocumentSchema,
} from "@knit-arcade/contracts";
import type { Condition } from "payload";
import { z } from "zod";

import { createDocumentKind } from "../kind.ts";
import {
  choice,
  type DocumentPart,
  group,
  integer,
  localizedText,
  picture,
  text,
} from "../parts.ts";

const PERIODS = [
  { value: "permanent", label: "Without an end" },
  { value: "season", label: "Every season anew" },
  { value: "window", label: "Some days" },
];

const isWindow: Condition = (_data, siblings) => siblings?.["kind"] === "window";

const dayDraft = z.string().nullish();
const periodDraft = z
  .discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal(["permanent", "season"]) }),
    z.strictObject({ kind: z.literal("window"), startsOn: dayDraft, endsOn: dayDraft }),
  ])
  .nullable();

const day = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null);
const periodSchema = z.object({ kind: z.string().nullish(), startsOn: day, endsOn: day });

/** Only the days of a window belong to the document, also if somebody has entered some before they chose another period. */
function readPeriod(row: unknown): JsonValue {
  const { kind, startsOn, endsOn } = periodSchema.parse(row ?? {});
  if (!kind) return null;
  return kind === "window" ? { kind, startsOn, endsOn } : { kind };
}

const period: DocumentPart = {
  fields: (name) => [
    {
      name,
      type: "group",
      label: "Period",
      admin: { description: "Fixed after the first publication" },
      fields: [
        { name: "kind", type: "select", label: "Progress counts", options: PERIODS },
        {
          name: "startsOn",
          type: "text",
          label: "First day",
          admin: {
            condition: isWindow,
            description: "In UTC, such as 2027-02-10. Later than today",
          },
        },
        {
          name: "endsOn",
          type: "text",
          label: "Day after the last one",
          admin: { condition: isWindow, description: "In UTC, 1 to 31 days after the first day" },
        },
      ],
    },
  ],
  read: (row, name) => ({ value: readPeriod(row[name]), reasons: [] }),
  keep: (value, name) => {
    const { kind = null, startsOn, endsOn } = periodSchema.parse(value ?? {});
    return { [name]: { kind, startsOn, endsOn } };
  },
  draft: periodDraft,
};

export const achievements = createDocumentKind({
  kind: "achievement",
  slug: "achievements",
  labels: { singular: "Achievement", plural: "Achievements" },
  title: "title",
  schema: achievementDocumentSchema,
  parts: {
    title: localizedText({ label: "Title", description: "At most 60 characters" }),
    description: localizedText({
      label: "Description",
      description: "At most 200 characters",
      isLong: true,
    }),
    picture: picture({ label: "Picture" }),
    sortOrder: integer({ label: "Position", description: "From 0 to 1000, the lowest first" }),
    metric: choice({
      label: "What counts",
      options: achievementMetricSchema.options,
      description: "Fixed after the first publication, like everything below",
    }),
    gameId: text({
      label: "Game",
      description:
        "The identifier of a game, such as memory-grid. Only for settled_sessions and best_performance. Empty means all games",
    }),
    minimumPerformance: integer({
      label: "Minimum performance",
      description: "From 1 to 1000, only for distinct_games. Empty means that every game counts",
    }),
    period,
    thresholds: group(
      {
        label: "Thresholds",
        description:
          "Each one above the one before. At most 1000 for best_performance, and 60 for level_reached",
      },
      Object.fromEntries(
        ACHIEVEMENT_TIERS.map((tier) => [
          tier,
          integer({ label: `${tier.charAt(0).toUpperCase()}${tier.slice(1)}` }),
        ]),
      ),
    ),
  },
});
