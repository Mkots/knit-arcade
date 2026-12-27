import { ITEM_LEVELS } from "@knit-arcade/contracts";
import { z } from "zod";

import { createDocumentKind } from "../kind.ts";
import { type DocumentPart, text } from "../parts.ts";

const fieldOf = (level: number) => `level${level}`;

const rowSchema = z.record(z.string(), z.unknown()).nullish();
const itemsSchema = z.array(z.object({ level: z.number(), itemId: z.string() }));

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
  keep: (value, name) => ({
    [name]: Object.fromEntries(
      itemsSchema.parse(value).map(({ level, itemId }) => [fieldOf(level), itemId]),
    ),
  }),
};

export const levelTracks = createDocumentKind({
  kind: "level-track",
  slug: "level-tracks",
  labels: { singular: "Level track", plural: "Level tracks" },
  title: "title",
  parts: {
    title: text({
      label: "Title",
      description: "At most 80 characters. Players never see it",
    }),
    items: itemsOfLevels,
  },
});
