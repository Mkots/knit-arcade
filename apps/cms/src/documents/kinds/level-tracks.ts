import { ITEM_LEVELS, levelTrackDocumentSchema } from "@knit-arcade/contracts";
import { z } from "zod";

import { createDocumentKind } from "../kind.ts";
import { type DocumentPart, text } from "../parts.ts";

const fieldOf = (level: number) => `level${level}`;

const rowSchema = z.record(z.string(), z.unknown()).nullish();
const itemsSchema = z.array(z.object({ level: z.number(), itemId: z.string() })).nullish();
const itemsDraft = z
  .array(z.strictObject({ level: z.literal([...ITEM_LEVELS]), itemId: z.string().trim().min(1) }))
  .superRefine((items, context) => {
    for (const [index, { level }] of items.entries()) {
      if (items.findIndex((item) => item.level === level) === index) continue;
      const message = "This level has an item already";
      context.addIssue({ code: "custom", path: [index, "level"], message });
    }
  })
  .nullable();

/** One field for each level, so that no level can be there twice. The platform names each one without an item. */
const itemsOfLevels: DocumentPart = {
  fields: (name) => [
    {
      name,
      type: "group",
      label: "Items",
      admin: {
        description:
          "The identifier of an item is the last part of its address in the CMS. Each item once, and none of the starter set. A refusal counts the filled levels from 0, so items.0 is the first of them",
      },
      fields: ITEM_LEVELS.map((level) => ({
        name: fieldOf(level),
        type: "text",
        label: `Item of level ${level}`,
      })),
    },
  ],
  read: (row, name) => {
    const fields = rowSchema.parse(row[name]) ?? {};
    const items = ITEM_LEVELS.flatMap((level) => {
      const itemId = z.string().trim().nullish().parse(fields[fieldOf(level)]);
      return itemId ? [{ level, itemId }] : [];
    });
    return { value: items, reasons: [] };
  },
  keep: (value, name) => {
    const items = itemsSchema.parse(value) ?? [];
    const itemOf = (level: number) => items.find((item) => item.level === level)?.itemId ?? null;
    return {
      [name]: Object.fromEntries(ITEM_LEVELS.map((level) => [fieldOf(level), itemOf(level)])),
    };
  },
  draft: itemsDraft,
};

export const levelTracks = createDocumentKind({
  kind: "level-track",
  slug: "level-tracks",
  labels: { singular: "Level track", plural: "Level tracks" },
  title: "title",
  schema: levelTrackDocumentSchema,
  parts: {
    title: text({
      label: "Title",
      description: "At most 80 characters. Players never see it",
    }),
    items: itemsOfLevels,
  },
});
